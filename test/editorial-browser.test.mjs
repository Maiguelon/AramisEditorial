import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { startEditorialTestApp } from "./support/editorial-test-app.mjs";

test("cockpit selects new pieces and keeps delayed content on the right piece", { timeout: 120_000 }, async (t) => {
  const app = await startEditorialTestApp({ seedDemoData: true });
  t.after(() => app.close());

  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(15_000);
  await page.goto(app.url);

  const title = page.getByPlaceholder("Working title", { exact: true });
  const switcher = page.locator(".pending-piece-select");
  const prompt = page.locator(".workspace-rebuild-box textarea");
  const createPeriod = page.getByRole("button", { name: "Create period", exact: true });

  await createPeriod.click();
  await page.getByLabel("Start date", { exact: true }).fill("2035-01-01");
  await page.getByRole("switch").click();
  await page.getByLabel("Posts", { exact: true }).fill("1");
  await page.getByLabel("Reels", { exact: true }).fill("0");
  await createPeriod.click();

  async function applyPlan(instructions) {
    await prompt.fill(instructions);
    await page.getByRole("button", { name: "Generate plan", exact: true }).click();
    const applied = page.waitForResponse((response) =>
      new URL(response.url()).pathname === "/api/planner/apply" && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save plan and generate content" }).click();
    const response = await applied;
    assert.equal(response.status(), 200);
    const { data } = await response.json();
    await page.getByRole("button", { name: "Replan period", exact: true }).waitFor();
    return data.pieces;
  }

  await prompt.fill("Crear un primer borrador.");
  await page.getByRole("button", { name: "Generate plan", exact: true }).click();
  await page.getByRole("heading", { name: "Review proposal" }).waitFor();
  assert.equal(await prompt.count(), 0);
  await page.getByRole("button", { name: "Edit instructions", exact: true }).click();
  assert.equal(await prompt.inputValue(), "Crear un primer borrador.");
  assert.equal(await page.getByRole("button", { name: "Save plan and generate content" }).count(), 0);

  const [initialPiece] = await applyPlan("Crear un post de presentación.");
  assert.equal(await switcher.inputValue(), String(initialPiece.idPieza));
  assert.equal(await title.inputValue(), initialPiece.tituloTrabajo);

  const generationError = "Writer could not finish the draft in this test.";
  await page.route("**/api/planner/apply", async (route) => {
    const response = await route.fetch();
    const payload = await response.json();
    payload.data.writerRuns[0] = {
      ...payload.data.writerRuns[0], success: false, error: generationError,
    };
    await route.fulfill({ response, json: payload });
  }, { times: 1 });
  await page.getByRole("button", { name: "Replan period", exact: true }).click();
  const [addedPiece] = await applyPlan("Agrega una pieza extra tipo reel.");
  assert.notEqual(addedPiece.idPieza, initialPiece.idPieza);
  assert.equal(await switcher.inputValue(), String(addedPiece.idPieza));
  assert.equal(await title.inputValue(), addedPiece.tituloTrabajo);
  assert.equal(await switcher.locator("option").count(), 2);
  const plan = page.getByRole("region", { name: "Plan pieces" });
  const originalTile = plan.getByRole("button").filter({ hasText: initialPiece.tituloTrabajo });
  const addedTile = plan.getByRole("button").filter({ hasText: addedPiece.tituloTrabajo });
  assert.equal(await plan.getByRole("button").count(), 2);
  assert.equal(await addedTile.getAttribute("aria-pressed"), "true");
  await page.getByText("Plan saved with generation errors", { exact: true }).waitFor();
  await page.getByText(generationError, { exact: false }).waitFor();

  await page.getByRole("button", { name: "Recreate piece", exact: true }).click();
  await page.getByLabel("Instructions for a new draft, caption and stories").waitFor();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await title.inputValue(), addedPiece.tituloTrabajo);

  const draft = page.getByPlaceholder("Draft", { exact: true });
  await originalTile.click();
  assert.equal(await switcher.inputValue(), String(initialPiece.idPieza));
  assert.equal(await originalTile.getAttribute("aria-pressed"), "true");
  const firstDraft = await draft.inputValue();
  await switcher.selectOption(String(addedPiece.idPieza));

  let recordRequest;
  let releaseResponse;
  const requestStarted = new Promise((resolve) => { recordRequest = resolve; });
  const responseReady = new Promise((resolve) => { releaseResponse = resolve; });
  await page.route("**/api/writer/run", async (route) => {
    recordRequest(route.request().postDataJSON());
    await responseReady;
    await route.fulfill({ json: { data: { result: { draft: "Late draft from another piece" } } } });
  });

  const draftBlock = page.locator(".field-block").filter({ has: draft });
  await draftBlock.getByRole("button", { name: "Regenerate", exact: true }).click();
  await draftBlock.getByRole("button", { name: "Apply", exact: true }).click();
  try {
    const writerRequest = await requestStarted;
    assert.equal(writerRequest.idPieza, addedPiece.idPieza);
    await switcher.selectOption(String(initialPiece.idPieza));
  } finally {
    releaseResponse();
  }

  const saveButton = page.getByRole("button", { name: "Save iteration" });
  await saveButton.and(page.locator(":enabled")).waitFor();
  assert.equal(await draft.inputValue(), firstDraft);

  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page.waitForFunction(
    (id) => document.querySelector(".pending-piece-select")?.value === id,
    String(addedPiece.idPieza),
  );
  assert.equal(await title.inputValue(), addedPiece.tituloTrabajo);

  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByText("The piece is ready internally. There are no remaining tasks in this period.", { exact: true }).waitFor();
  assert.equal(await switcher.inputValue(), String(addedPiece.idPieza));

  const queue = page.getByRole("complementary", { name: "Review queue" });
  await queue.getByRole("button", { name: /April 2026/ }).first().click();
  await queue.getByText(/^Reviewed periods/).click();
  const archivedPeriod = queue.getByRole("button", { name: /January 2035/ });
  await archivedPeriod.click();
  await page.getByText("Approved internally", { exact: true }).waitFor();
  assert.equal(await switcher.inputValue(), String(initialPiece.idPieza));
  assert.equal(await archivedPeriod.getAttribute("aria-current"), "true");

  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "Clients", exact: true }).click();
  await page.getByRole("link", { name: /Brava Estetica/ }).click();
  await page.getByRole("heading", { name: "Brava Estetica", level: 1 }).waitFor();
  await page.getByRole("button", { name: "Period content", exact: true }).click();
  const periodPicker = page.getByRole("combobox", { name: "Period for client content" });
  const olderPeriod = await periodPicker.getByRole("option", { name: /Mar 01, 2026/ }).getAttribute("value");
  assert.ok(olderPeriod);
  const olderPieces = await app.request(`/api/piezas-contenido?idPeriodo=${olderPeriod}`);
  assert.ok(olderPieces.length > 0);
  await periodPicker.selectOption(olderPeriod);
  await page.getByRole("heading", { name: olderPieces[0].tituloTrabajo, exact: true }).waitFor();

  await navigation.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
  const voice = page.getByRole("textbox", { name: "Brand voice", exact: true });
  await voice.fill("Use short direct sentences in this test.");
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await page.getByText("Settings saved", { exact: true }).waitFor();
});
