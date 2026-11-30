import assert from "node:assert/strict";
import { execFile, fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { cp, mkdir, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { parse } from "dotenv";
import pg from "pg";

const root = fileURLToPath(new URL("../../", import.meta.url));
const workspaceRoot = join(root, ".next", "editorial-tests");
const exec = promisify(execFile);

async function getDatabaseConfig() {
  const localEnv = await readFile(join(root, ".env")).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return "";
  });
  const connectionString = process.env.EDITORIAL_TEST_DATABASE_URL
    ?? process.env.DATABASE_URL
    ?? parse(localEnv).DATABASE_URL;
  assert.ok(connectionString, "Set EDITORIAL_TEST_DATABASE_URL or configure DATABASE_URL in .env.");

  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("The local PostgreSQL connection URL is invalid.");
  }
  assert.ok(
    ["postgresql:", "postgres:"].includes(url.protocol)
      && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    "Integration tests require a local PostgreSQL connection.",
  );
  url.pathname = "/postgres";
  // Ignore connection options that could override the host or database above.
  url.search = "";
  return url;
}

async function seedDatabase(connectionString, seedDemoData) {
  const db = new pg.Client({ connectionString, connectionTimeoutMillis: 5000 });
  try {
    await db.connect();
    for (const file of seedDemoData ? ["lookups.sql", "test-data.sql"] : ["lookups.sql"]) {
      await db.query(await readFile(join(root, "prisma", "seeds", file), "utf8"));
    }
  } finally {
    await db.end();
  }
}

async function waitForServer(server) {
  const timeout = AbortSignal.timeout(60_000);
  return new Promise((resolve, reject) => {
    server.once("message", resolve);
    server.once("error", reject);
    server.once("exit", (code) => reject(new Error(`Test server exited (${code}).`)));
    timeout.addEventListener("abort", () => reject(new Error("Test server startup timed out.")), { once: true });
  });
}

export async function startEditorialTestApp({ port = 0, seedDemoData = false } = {}) {
  const adminUrl = await getDatabaseConfig();
  const database = `editorial_test_${randomUUID().replaceAll("-", "")}`;
  const testUrl = new URL(adminUrl);
  testUrl.pathname = `/${database}`;
  const env = {
    ...process.env,
    NODE_ENV: "development",
    DATABASE_URL: testUrl.toString(),
    NEXT_TELEMETRY_DISABLED: "1",
    PLANNER_PROVIDER: "stub",
    WRITER_PROVIDER: "stub",
    STORY_ADAPTER_PROVIDER: "stub",
    OPENAI_API_KEY: "",
  };

  const admin = new pg.Client({ connectionString: adminUrl.toString(), connectionTimeoutMillis: 5000 });
  let databaseCreated = false;
  let workspace;
  let server;
  let closed = false;

  async function close() {
    if (closed) return;
    closed = true;
    try {
      if (server?.connected) {
        const exited = once(server, "exit");
        server.disconnect();
        await exited;
      }
      if (databaseCreated) await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
    } finally {
      await admin.end();
      if (workspace) {
        assert.equal(dirname(workspace), await realpath(workspaceRoot));
        await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
      }
    }
  }

  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${database}"`);
    databaseCreated = true;
    await exec(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { cwd: root, env });
    await seedDatabase(env.DATABASE_URL, seedDemoData);

    await mkdir(workspaceRoot, { recursive: true });
    workspace = await mkdtemp(join(await realpath(workspaceRoot), "app-"));
    await Promise.all(["src", "public", "tsconfig.json", "next.config.ts"].map((entry) =>
      cp(join(root, entry), join(workspace, entry), { recursive: true }),
    ));
    server = fork(fileURLToPath(new URL("./editorial-test-server.mjs", import.meta.url)), [workspace, String(port)], {
      env,
      execArgv: [],
    });
    const url = await waitForServer(server);

    async function request(path, { method = "GET", body, status = 200 } = {}) {
      const response = await fetch(new URL(path, url), {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(45_000),
      });
      const content = await response.text();
      const json = response.headers.get("content-type")?.includes("application/json");
      assert.equal(response.status, status, `${method} ${path}: ${json ? content : response.statusText}`);
      if (!json) return content;
      const payload = JSON.parse(content);
      return status >= 400 ? payload.error : payload.data;
    }

    return { url, request, close };
  } catch (error) {
    await close();
    throw error;
  }
}
