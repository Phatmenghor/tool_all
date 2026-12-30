/* Engineering metrics from repository evidence: node scripts/report/engineering-metrics.mjs [--stdout]
   Writes docs/report/engineering-metrics.json. Nothing is estimated silently: an unmeasurable value is the string "UNKNOWN".
   Owner visual review is DEFERRED TO OWNER and is never counted. */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const UNKNOWN = "UNKNOWN";
const VERDICTS = ["PASS", "NOT TESTED", "PENDING", "BLOCKED", "FAIL", "PARTIAL"];

export function parseCsv(text) {
  const rows = [[]];
  const fields = text.replace(/^\uFEFF/, "").matchAll(/(?:^|,|\r?\n)(?:"((?:[^"]|"")*)"|([^,"\r\n]*))/g);
  for (const [match, quoted, plain] of fields) {
    if (/^[\r\n]/.test(match)) rows.push([]);
    rows.at(-1).push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
  }
  return rows.filter((r) => r.length > 1 || r[0]);
}

const pct = (n, d) => (d > 0 ? Math.round((n / d) * 1000) / 10 : UNKNOWN);
const localTime = (s) => { const t = new Date(String(s).replace(" ", "T")).getTime(); return Number.isNaN(t) ? null : t; };

/* inputs: { inventory: [{slug,status}], tools: [{file, mtime, text}], bugsCsv, translations: [{file, title, result, text}],
   verified: tsv text, tasks: tsv text, supervisor: object|null, now: ms } */
export function computeMetrics(inputs) {
  const now = inputs.now ?? Date.now();
  const slugs = new Set(inputs.inventory.map((r) => r.slug).filter(Boolean));
  const total = slugs.size;
  const implemented = new Set(inputs.inventory.filter((r) => r.slug && r.status === "READY").map((r) => r.slug)).size;

  // Latest row per slug; later file mtime wins, within a file the later line wins.
  const latest = new Map();
  const unknownSlugs = new Set();
  for (const f of [...inputs.tools].sort((a, b) => a.mtime - b.mtime || a.file.localeCompare(b.file))) {
    const rows = parseCsv(f.text);
    const head = rows.shift() ?? [];
    const [iSlug, iVerdict] = [head.indexOf("slug"), head.indexOf("verdict")];
    if (iSlug < 0 || iVerdict < 0) continue;
    for (const r of rows) {
      const slug = r[iSlug], verdict = (r[iVerdict] ?? "").trim().toUpperCase();
      if (!slug) continue;
      if (!slugs.has(slug)) { unknownSlugs.add(slug); continue; }
      latest.set(slug, { verdict, file: f.file });
    }
  }
  const verdicts = Object.fromEntries(VERDICTS.map((v) => [v, 0]));
  let other = 0;
  for (const { verdict } of latest.values()) {
    if (verdict in verdicts) verdicts[verdict]++; else other++;
  }
  const noRow = total - latest.size;

  const translation = inputs.translations.map((t) => {
    const family = (t.title.replace(/^#\s*/, "").match(/^T\d+\s*[-:]?\s*(.*)$/)?.[1] ?? t.title).trim();
    const state = t.result === "done" ? "done" : t.result ? `partial (${t.result})` : "no RESULT line";
    return { report: t.file, family, state };
  });
  const tDone = translation.filter((t) => t.state === "done").length;

  const bugs = parseCsv(inputs.bugsCsv ?? "");
  const bh = bugs.shift() ?? [];
  const bStatus = bh.indexOf("Status");
  const bugStates = {};
  for (const r of bugs) { const s = (r[bStatus] ?? "").trim().toUpperCase(); if (s) bugStates[s] = (bugStates[s] ?? 0) + 1; }
  const openBugs = Object.entries(bugStates).filter(([s]) => s !== "PASS").reduce((n, [, c]) => n + c, 0);

  const vrows = (inputs.verified ?? "").split("\n").map((l) => l.split("\t")).filter((r) => r.length >= 4 && localTime(r[2]) !== null);
  const lastV = vrows.sort((a, b) => localTime(a[2]) - localTime(b[2])).at(-1);
  let tests = { passed: UNKNOWN, failed: UNKNOWN, checkpoint: UNKNOWN, at: UNKNOWN, note: UNKNOWN };
  if (lastV) {
    const note = lastV[3];
    const p = /(\d+)\s+(?:backend tests?\s+)?passed/i.exec(note), f = /(\d+)\s+failed/i.exec(note);
    tests = { passed: p ? Number(p[1]) : UNKNOWN, failed: f ? Number(f[1]) : UNKNOWN, checkpoint: lastV[0], at: lastV[2], note };
  }

  const tasks = (inputs.tasks ?? "").split("\n").map((l) => l.split("\t")).filter((r) => r.length >= 4 && r[0] !== "id");
  const statuses = {};
  for (const r of tasks) statuses[r[1]] = (statuses[r[1]] ?? 0) + 1;
  const doneTimes = tasks.filter((r) => r[1] === "done").map((r) => localTime(r[3])).filter((t) => t !== null);
  const within = (h) => doneTimes.filter((t) => t > now - h * 3.6e6 && t <= now).length;
  const sup = inputs.supervisor?.done;
  const lastHour = sup?.lastHour ?? within(1), last24h = sup?.last24h ?? within(24);
  const perHour24 = last24h / 24;
  const remainingTasks = (statuses.pending ?? 0) + (statuses.active ?? 0);
  const eta = perHour24 > 0 && remainingTasks > 0
    ? { hours: Math.round((remainingTasks / perHour24) * 10) / 10, scope: "queued task rows only (pending + active)",
        assumption: "average done-tasks per hour over the last 24 h stays constant; deferred tasks and tools with no verdict row are not included" }
    : { hours: UNKNOWN, scope: "queued task rows only (pending + active)", assumption: remainingTasks === 0 ? "no pending or active tasks" : "no completed tasks in the last 24 h" };

  return {
    generatedAt: new Date(now).toISOString(),
    tools: { total, noRow, unknownSlugsInReports: unknownSlugs.size },
    implementation: { implemented, percent: pct(implemented, total), basis: "inventory status READY (a tool exists and is exposed); says nothing about correctness" },
    functionalCorrectness: {
      PASS: verdicts.PASS, "NOT TESTED": verdicts["NOT TESTED"], PENDING: verdicts.PENDING, BLOCKED: verdicts.BLOCKED,
      FAIL: verdicts.FAIL, PARTIAL: verdicts.PARTIAL, otherVerdict: other, noRow,
      percentPass: pct(verdicts.PASS, total),
      basis: "latest row per slug across docs/parallel/reports/*tools.csv (newest file wins); PASS requires an independent oracle",
      toolsPerHour: UNKNOWN, toolsPerHourNote: "verdict rows carry no timestamps, so a per-tool rate is not measurable",
    },
    automatedTests: tests,
    translation: {
      reports: translation.length, done: tDone, partial: translation.length - tDone,
      percentOfReportsDone: pct(tDone, translation.length),
      stringLevelCoveragePercent: UNKNOWN,
      note: "A report with RESULT: done means that worker finished its audited slice; it is not a percentage of all Khmer strings. Tail reports (T24 to T27) exist because earlier passes left gaps.",
      families: translation,
    },
    knownDefects: { openBugRows: openBugs, byStatus: bugStates, failTools: verdicts.FAIL, source: "docs/report/bugs.csv and FAIL verdicts" },
    ownerVisualReview: { state: "DEFERRED TO OWNER", counted: false },
    progress: {
      taskStatuses: statuses, doneLastHour: lastHour, doneLast24h: last24h, doneTasksPerHour24h: Math.round(perHour24 * 10) / 10,
      source: sup ? "docs/parallel/supervisor.json done" : ".ai/work/tasks/QUEUE.tsv updated timestamps", eta,
    },
  };
}

export function collectInputs(root) {
  const read = (f) => (existsSync(root + f) ? readFileSync(root + f, "utf8") : "");
  const dir = root + "docs/parallel/reports/";
  const files = existsSync(dir) ? readdirSync(dir) : [];
  let supervisor = null;
  try { supervisor = JSON.parse(read("docs/parallel/supervisor.json")); } catch {}
  return {
    inventory: read("docs/report/inventory.jsonl").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } }),
    tools: files.filter((f) => /tools\.csv$/.test(f)).map((f) => ({ file: f, mtime: statSync(dir + f).mtimeMs, text: readFileSync(dir + f, "utf8") })),
    translations: files.filter((f) => /^T\d+\.md$/.test(f)).sort().map((f) => {
      const text = readFileSync(dir + f, "utf8");
      return { file: f, title: text.split("\n")[0], result: /^RESULT:\s*(.+)$/m.exec(text)?.[1].trim() ?? "", text };
    }),
    bugsCsv: read("docs/report/bugs.csv"), verified: read(".ai/work/logs/verified.tsv"), tasks: read(".ai/work/tasks/QUEUE.tsv"), supervisor,
  };
}

export const buildMetrics = (root) => computeMetrics(collectInputs(root));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const out = JSON.stringify(buildMetrics(root), null, 2) + "\n";
  if (process.argv.includes("--stdout")) process.stdout.write(out);
  else { writeFileSync(root + "docs/report/engineering-metrics.json", out); console.log("docs/report/engineering-metrics.json written"); }
}
