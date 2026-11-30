import { createServer } from "node:http";
import next from "next";

const [dir, port] = process.argv.slice(2);
const hostname = "127.0.0.1";
const app = next({ dev: true, dir, hostname, webpack: true });
const handle = app.getRequestHandler();
const server = createServer(handle);

process.on("disconnect", () => process.exit(0));

await app.prepare();
server.on("error", (error) => {
  console.error(error.message);
  process.exit(1);
});
server.listen(Number(port), hostname, () => {
  process.send(`http://${hostname}:${server.address().port}`);
});
