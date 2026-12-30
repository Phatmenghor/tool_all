/* Writes .ai/work/reports/HANDOFF.md, the current state for any new session or account: node scripts/handoff.mjs ["next action"]
 * Generated from the queue, the evidence files and git (atomic write). The supervisor runs it every five minutes. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (f) => (existsSync(root + f) ? readFileSync(root + f, "utf8") : "");
const list = (dir, pattern) => (existsSync(root + dir) ? readdirSync(root + dir).filter((f) => pattern.test(f)).map((f) => `${dir}/${f}`) : []);
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

const slugs = new Set(read("docs/report/inventory.jsonl").split("\n").filter(Boolean).map((l) => JSON.parse(l).slug));
const correct = new Set();
for (const f of list("docs/parallel/reports", /tools.*\.csv$/)) for (const line of read(f).split("\n")) { const [slug, , verdict] = line.split(","); if (slugs.has(slug) && verdict === "PASS") correct.add(slug); }
const views = new Map();
for (const f of list("docs/report/visual", /\.csv$/).sort((a, b) => statSync(root + a).mtimeMs - statSync(root + b).mtimeMs))
  for (const line of read(f).split("\n")) { const [slug, viewport, locale, theme, verdict] = line.split(","); if (slugs.has(slug)) views.set(`${slug},${viewport},${locale},${theme}`, verdict); }
const reviewed = new Set(), failing = new Set();
for (const [key, verdict] of views) { const slug = key.split(",")[0]; reviewed.add(slug); if (verdict === "FAIL") failing.add(slug); }
const captured = new Set(), autoFail = new Set();
for (const f of list("docs/report/results", /^ui-.*\.jsonl$/)) {
  const latest = new Map();
  for (const line of read(f).split("\n")) try { const r = JSON.parse(line); latest.set(r.slug, r); } catch {}
  for (const [slug, r] of latest) if (slugs.has(slug)) { if (r.shots) captured.add(slug); if (r.status === "FAIL") autoFail.add(slug); }
}
const complete = [...slugs].filter((s) => correct.has(s) && captured.has(s) && reviewed.has(s) && !failing.has(s) && !autoFail.has(s)).length;

const tasks = read(".ai/work/tasks/QUEUE.tsv").split("\n").filter((l) => /^[A-Z]+\d+[a-z]?\t/.test(l)).map((l) => l.split("\t"));
const of = (status) => tasks.filter((t) => t[1] === status);
const changed = git("status", "--short").split("\n").filter(Boolean);
const previousNext = read(".ai/work/reports/HANDOFF.md").split("## Next actions\n")[1]?.trim();
const next = process.argv[2] ?? previousNext ?? "Claim the next pending task: bash scripts/task.sh list";
const text = `# Handoff (generated ${new Date().toISOString().slice(0, 16)}Z by scripts/handoff.mjs; do not edit)

## Goal
Finish and verify all ${slugs.size} tools. Rules: .ai/standards/rules.md. State and decisions: .ai/MEMORY.md.

## Progress
- Fully completed: ${complete} of ${slugs.size} (${((complete / slugs.size) * 100).toFixed(1)}%)
- Correctness passed: ${correct.size}. Screenshots captured: ${captured.size}. Visually reviewed: ${reviewed.size}, with a failure: ${failing.size}. Browser run failing: ${autoFail.size}.
- Queue: ${of("done").length} done, ${of("active").length} active, ${of("pending").length} pending, ${of("blocked").length + of("failed").length} blocked or failed, ${of("deferred").length} deferred to the owner.

## Git
- Branch ${git("branch", "--show-current")}, ${git("log", "-1", "--format=%h %s")}
- Uncommitted files: ${changed.length} (keep them; they may belong to a running worker)

## Active assignments (check the process before releasing: bash scripts/task.sh reap)
${of("active").map((t) => `- ${t[0]} ${t[2]} since ${t[3]}`).join("\n") || "- none"}

## Blocked
${[...of("blocked"), ...of("failed")].map((t) => `- ${t[0]}: ${t[5]}`).join("\n") || "- none"}

## Execution rules (permanent)
Scale agents to free memory; refill as workers finish; report idle capacity with its reason (.ai/standards/rules.md). Claude tasks to dispatch: docs/parallel/dispatch.json.

## Workers
- Supervisor: node scripts/agent-supervisor.mjs (stop: touch docs/parallel/STOP). Screenshots: node scripts/report/supervisor.mjs. Dashboard: node scripts/dashboard.mjs (http://127.0.0.1:3999).

## Next actions
${next}
`;
mkdirSync(`${root}.ai/work/reports`, { recursive: true });
writeFileSync(`${root}.ai/work/reports/HANDOFF.md.tmp`, text);
renameSync(`${root}.ai/work/reports/HANDOFF.md.tmp`, `${root}.ai/work/reports/HANDOFF.md`);
