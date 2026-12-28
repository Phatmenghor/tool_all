/* Live progress of the shared task queue: node scripts/dashboard.mjs  ->  http://127.0.0.1:3999 (read-only). */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { cpus, freemem, loadavg, totalmem } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (f) => (existsSync(root + f) ? readFileSync(root + f, "utf8") : "");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Which inventory groups a task title covers.
const GROUPS = { calculator: "calculator-tools", units: "unit-conversion-tools", datetime: "date-time-tools", text: "text-tools", dev: "developer-tools", sec: "security-privacy-tools", csv: "data-csv-tools", office: "document-office-tools", archive: "file-archive-tools", image: "image-tools", qr: "qr-barcode-tools", audio: "audio-tools", video: "video-tools", datagen: "data-generators", uuid: "uuid-id-generators", PDF: "pdf" };
const memory = () => {
  try {
    const free = /free percentage:\s*(\d+)%/.exec(execFileSync("memory_pressure", ["-Q"], { encoding: "utf8" }))?.[1];
    if (free) return 100 - Number(free);
  } catch {}
  return Math.round(100 - (freemem() / totalmem()) * 100);
};

/** Per-tool evidence counts, read from the same files the report is built from. */
function evidence() {
  const slugs = new Set(read("docs/report/inventory.jsonl").split("\n").filter(Boolean).map((l) => JSON.parse(l).slug));
  const list = (dir, pattern) => (existsSync(root + dir) ? readdirSync(root + dir).filter((f) => pattern.test(f)).map((f) => `${dir}/${f}`) : []);
  const captured = new Set(), autoFail = new Set();
  for (const f of list("docs/report/results", /^ui-.*\.jsonl$/)) {
    const latest = new Map();
    for (const line of read(f).split("\n")) try { const r = JSON.parse(line); latest.set(r.slug, r); } catch {}
    for (const [slug, r] of latest) if (slugs.has(slug)) { if (r.shots) captured.add(slug); if (r.status === "FAIL") autoFail.add(slug); }
  }
  // the newest verdict per view wins; a tool is visually passed when none of its views is failing
  const views = new Map();
  for (const f of list("docs/report/visual", /\.csv$/).sort((a, b) => statSync(root + a).mtimeMs - statSync(root + b).mtimeMs))
    for (const line of read(f).split("\n")) { const [slug, viewport, locale, theme, verdict] = line.split(","); if (slugs.has(slug)) views.set(`${slug},${viewport},${locale},${theme}`, verdict); }
  const reviewed = new Set(), visualFail = new Set();
  for (const [key, verdict] of views) { const slug = key.split(",")[0]; reviewed.add(slug); if (verdict === "FAIL") visualFail.add(slug); }
  const functional = new Set();
  for (const f of list("docs/parallel/reports", /tools.*\.csv$/)) for (const line of read(f).split("\n")) { const [slug, , verdict] = line.split(","); if (slugs.has(slug) && verdict === "PASS") functional.add(slug); }
  const complete = [...slugs].filter((s) => captured.has(s) && !autoFail.has(s) && reviewed.has(s) && !visualFail.has(s) && functional.has(s)).length;
  return { total: slugs.size, captured: captured.size, reviewed: reviewed.size, functional: functional.size, complete, visualFail: visualFail.size, autoFail: autoFail.size };
}

function state() {
  const counts = JSON.parse(read("docs/parallel/coverage.json") || '{"counts":{}}').counts;
  const tasks = read("docs/TASKS.tsv").split("\n").filter((l) => /^[WFV]\d/.test(l)).map((l) => {
    const [id, status, owner, at, title, note] = l.split("\t");
    const words = title.replace(/^UI\/UX pass: /, "").split(/[\s(]+/);
    const tools = words.reduce((n, w) => n + (counts[GROUPS[w] ?? `${w}-tools`] ?? 0), 0);
    return { id, status, owner, at, title, note, tools, verified: /verified in browser/.test(note) };
  });
  const sum = (list) => list.reduce((n, t) => n + t.tools, 0);
  const done = tasks.filter((t) => t.status === "done");
  const times = done.map((t) => new Date(t.at.replace(" ", "T")).getTime()).sort();
  const first = Math.min(...tasks.filter((t) => t.at !== "-").map((t) => new Date(t.at.replace(" ", "T")).getTime()));
  const hours = times.length ? (times.at(-1) - first) / 3.6e6 : 0;
  const rate = hours > 0.05 ? done.length / hours : 0;
  const hb = "docs/parallel/heartbeats";
  const workers = existsSync(root + hb) ? readdirSync(root + hb).map((id) => {
    const [pid, at] = read(`${hb}/${id}`).trim().split(" ");
    let alive = true;
    try { process.kill(Number(pid), 0); } catch { alive = false; }
    return { id, owner: tasks.find((t) => t.id === id)?.owner, alive, age: Math.round(Date.now() / 1000 - Number(at)) };
  }) : [];
  const sup = JSON.parse(read("docs/parallel/supervisor.json") || "{}");
  const history = read("docs/parallel/supervisor-history.log").trim().split("\n").slice(-15).reverse();
  const perProvider = Object.keys(sup.target ?? {}).map((ai) => ({
    ai, active: sup.active[ai], target: sup.target[ai], capacity: sup.capacity[ai], reason: sup.reasons[ai],
    done: done.filter((t) => t.owner === ai).length, rate: hours > 0.05 ? done.filter((t) => t.owner === ai).length / hours : 0,
  }));
  return { evidence: evidence(), sup, history, perProvider, tasks, done, rate, workers, total: sum(tasks), implemented: sum(done), verified: sum(tasks.filter((t) => t.verified)) };
}

function page() {
  const s = state();
  const left = s.tasks.length - s.done.length;
  const pct = (n) => (s.total ? ((n / s.total) * 100).toFixed(1) : "0");
  const checkpoint = existsSync(`${root}docs/CHECKPOINT.md`) ? statSync(`${root}docs/CHECKPOINT.md`).mtime.toLocaleString() : "-";
  const e = s.evidence;
  const share = (ai) => (s.done.length ? `${Math.round((s.done.filter((t) => t.owner === ai).length / s.done.length) * 100)}%` : "-");
  const cards = [
    ["Claude share of done tasks", share("claude")], ["Codex share of done tasks", share("codex")],
    ["Tools in inventory", e.total], ["Screenshot captured", e.captured], ["Visually reviewed", e.reviewed], ["Functionally verified", e.functional], ["Fully completed", e.complete], ["Visual fail", e.visualFail], ["Browser run fail", e.autoFail], ["Pending completion", e.total - e.complete],
    ["Tools in queue", s.total], ["Implemented", `${s.implemented} (${pct(s.implemented)}%)`], ["Browser verified", `${s.verified} (${pct(s.verified)}%)`],
    ["Groups done", `${s.done.length}/${s.tasks.length}`], ["Speed", s.rate ? `${s.rate.toFixed(1)} groups/h` : "-"], ["Time left (implementation)", s.rate ? `${Math.ceil((left / s.rate) * 60)} min` : "-"],
    ["CPU load", `${loadavg()[0].toFixed(1)} of ${cpus().length}`], ["Memory used", `${memory()}%`], ["Last checkpoint", checkpoint],
  ];
  const inApp = s.tasks.filter((t) => t.status === "active" && !s.workers.some((w) => w.id === t.id)).map((t) => `<tr><td>${esc(t.owner)}</td><td>${esc(t.id)}</td><td>assigned (in-app agent)</td><td>since ${esc(t.at)}</td></tr>`).join("");
  const workers = inApp + s.workers.map((w) => `<tr><td>${esc(w.owner ?? "?")}</td><td>${esc(w.id)}</td><td>${w.alive ? "working" : "gone"}</td><td>${w.age}s ago</td></tr>`).join("") || "<tr><td colspan=4>No active worker</td></tr>";
  const providers = s.perProvider.map((p) => `<tr><td>${p.ai}</td><td>${p.active} of ${p.target}</td><td>${p.capacity ?? "not measurable"}${p.capacity == null ? "" : "%"}</td><td>${p.done}</td><td>${p.rate ? p.rate.toFixed(1) + "/h" : "-"}</td><td>${esc(p.reason || "available")}</td></tr>`).join("") || "<tr><td colspan=6>Supervisor not running</td></tr>";
  const history = s.history.map((h) => `<li>${esc(h)}</li>`).join("");
  const rows = s.tasks.map((t) => `<tr class="${esc(t.status)}"><td>${t.id}</td><td>${esc(t.status)}</td><td>${esc(t.owner)}</td><td>${t.tools || ""}</td><td>${t.verified ? "yes" : "no"}</td><td>${esc(t.title.replace("UI/UX pass: ", ""))}</td><td>${esc(t.note === "-" ? "" : t.note)}</td></tr>`).join("");
  return `<!doctype html><meta charset=utf-8><meta http-equiv=refresh content=15><meta name=viewport content="width=device-width"><title>ShadowTools progress</title><style>:root{color-scheme:light dark}body{font:14px/1.5 system-ui;margin:24px}.c{display:flex;flex-wrap:wrap;gap:12px}.c div{border:1px solid #8884;border-radius:12px;padding:12px 16px}.c b{display:block;font-size:18px}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #8884;padding:4px 8px;text-align:left}.active td{font-weight:600}.failed td,.blocked td{color:#dc2626}</style><h1>ShadowTools progress</h1><div class=c>${cards.map(([k, v]) => `<div>${k}<b>${esc(v)}</b></div>`).join("")}</div><table><tr><th>Provider<th>Workers<th>Capacity left<th>Groups done<th>Speed<th>State</tr>${providers}</table><table><tr><th>Worker<th>Task<th>State<th>Heartbeat</tr>${workers}</table><table><tr><th>Task<th>Status<th>Owner<th>Tools<th>Verified<th>Group<th>Note</tr>${rows}</table><h2>Fallback history</h2><ul>${history}</ul>`;
}

createServer((req, res) => {
  const json = req.url === "/state.json";
  res.writeHead(200, { "content-type": json ? "application/json" : "text/html; charset=utf-8" });
  res.end(json ? JSON.stringify(state()) : page());
}).listen(Number(process.env.DASHBOARD_PORT || 3999), "127.0.0.1", () => console.log("http://127.0.0.1:3999"));
