// Loopback-only server that hands captured JSON to the Figma plugin. Never binds a public address.
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discoverRoutes } from "./discover.mjs";

const PORT = Number(process.env.PORT || 3777);
const DIR = process.env.SYNC_DIR || join(tmpdir(), "learning-mode-ui-sync");
const send = (res, code, body, type = "application/json") => { res.writeHead(code, { "content-type": type, "access-control-allow-origin": "*", "access-control-allow-private-network": "true" }); res.end(body); };

const handler = (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, "");
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/health") return send(res, 200, JSON.stringify({ ok: true, dir: DIR }));
  if (path === "/routes") return send(res, 200, JSON.stringify(discoverRoutes()));
  if (path === "/captures") return send(res, 200, existsSync(join(DIR, "index.json")) ? readFileSync(join(DIR, "index.json")) : "[]");
  const m = path.match(/^\/capture\/([a-z0-9_.-]+)$/i);
  if (m && existsSync(join(DIR, `${m[1]}.json`))) return send(res, 200, readFileSync(join(DIR, `${m[1]}.json`)));
  send(res, 404, JSON.stringify({ error: "not found" }));
};
let started = 0;
for (const host of ["127.0.0.1", "::1"]) {
  const s = createServer(handler);
  s.on("error", (e) => { if (host === "127.0.0.1") { console.error(e.message); process.exit(1); } });
  s.listen(PORT, host, () => { started++; console.log(`listening on http://${host.includes(":") ? `[${host}]` : host}:${PORT}  (captures: ${DIR})`); });
}
