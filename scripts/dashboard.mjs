/* Live progress of the shared task queue: node scripts/dashboard.mjs  ->  http://127.0.0.1:3999 (read-only). */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { cpus, freemem, platform, totalmem } from "node:os";
import { fileURLToPath } from "node:url";
import { buildMetrics } from "./report/engineering-metrics.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (f) => {
  try { return readFileSync(root + f, "utf8"); } catch (error) {
    if (error.code === "ENOENT") return "";
    throw error;
  }
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const command = (program, args) => {
  try {
    return execFileSync(program, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 1000 }).trim();
  } catch {
    return "";
  }
};

const memory = () => {
  const free = /free percentage:\s*(\d+)%/.exec(command("memory_pressure", ["-Q"]))?.[1];
  return free === undefined ? Math.round((1 - freemem() / totalmem()) * 100) : 100 - Number(free);
};

function swap() {
  if (platform() === "darwin") {
    const usage = command("sysctl", ["-n", "vm.swapusage"]);
    const used = /used = ([\d.]+[KMGT])/.exec(usage)?.[1];
    const total = /total = ([\d.]+[KMGT])/.exec(usage)?.[1];
    return used && total ? `${used} / ${total}` : null;
  }
  if (platform() === "linux") {
    const info = readFileSync("/proc/meminfo", "utf8");
    const total = /^SwapTotal:\s+(\d+) kB/m.exec(info)?.[1];
    const free = /^SwapFree:\s+(\d+) kB/m.exec(info)?.[1];
    if (total && free) return `${((total - free) / 1024).toFixed(1)} MiB / ${(total / 1024).toFixed(1)} MiB`;
  }
  return null;
}

function cpuTicks() {
  return cpus().reduce(({ total, idle }, { times }) => ({
    total: total + Object.values(times).reduce((sum, ticks) => sum + ticks, 0),
    idle: idle + times.idle,
  }), { total: 0, idle: 0 });
}

let previousTicks = cpuTicks();
let cpuUsage = null;
setInterval(() => {
  const current = cpuTicks();
  const total = current.total - previousTicks.total;
  const idle = current.idle - previousTicks.idle;
  cpuUsage = total > 0 && idle >= 0 && idle <= total ? Math.round(100 * (1 - idle / total)) : null;
  previousTicks = current;
}, 1000).unref();

const list = (dir, pattern) => existsSync(root + dir)
  ? readdirSync(root + dir).filter((f) => pattern.test(f)).sort().map((f) => `${dir}/${f}`)
  : [];

function* jsonRows(file) {
  for (const line of read(file).split("\n")) {
    if (!line.trim()) continue;
    // A worker may still be appending the last row.
    try { yield JSON.parse(line); } catch {}
  }
}

function csvRows(file) {
  const rows = [[]];
  const fields = read(file).replace(/^\uFEFF/, "").matchAll(/(?:^|,|\r?\n)(?:"((?:[^"]|"")*)"|([^,"\r\n]*))/g);
  for (const [match, quoted, plain] of fields) {
    if (/^[\r\n]/.test(match)) rows.push([]);
    rows.at(-1).push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
  }
  const header = rows.shift();
  return rows.map((row) => Object.fromEntries(header.map((key, index) => [key, row[index] ?? ""])));
}

const dimensions = {
  english: ["locale", "en"],
  khmer: ["locale", "kh"],
  desktop: ["viewport", "desktop"],
  tablet: ["viewport", "tablet"],
  mobile: ["viewport", "mobile"],
};

/** Use the workbook's evidence files and latest-row and visual verdict rules. */
function evidence() {
  const inventory = new Map([...jsonRows("docs/report/inventory.jsonl")].filter((r) => r.slug).map((r) => [r.slug, r]));
  const captured = new Set(), autoFail = new Set(), blocked = new Set();
  const shots = new Map(), failures = new Map();
  const addFailure = (slug, detail) => {
    const tool = inventory.get(slug);
    if (!failures.has(slug)) failures.set(slug, { slug, name: tool.name, category: tool.category, details: [] });
    failures.get(slug).details.push(detail);
  };
  for (const file of list("docs/report/results", /^ui-.*\.jsonl$/)) {
    const latest = new Map();
    for (const row of jsonRows(file)) if (inventory.has(row.slug)) latest.set(row.slug, row);
    for (const [slug, row] of latest) {
      if (row.shots?.length) {
        captured.add(slug);
        if (!shots.has(slug)) shots.set(slug, row.shots);
      }
      const status = row.status === "FAIL" && row.note?.includes("ERR_NAME_NOT_RESOLVED") ? "BLOCKED" : row.status;
      if (status !== "FAIL" && status !== "BLOCKED") continue;
      (status === "FAIL" ? autoFail : blocked).add(slug);
      addFailure(slug, {
        kind: status === "FAIL" ? "browser" : "blocked", view: row.variant,
        note: row.note, expected: row.expected, actual: row.actual, shots: row.shots ?? [],
        diagnostics: [...(row.layout ?? []), ...(row.a11y ?? []), ...(row.contrast ?? []), ...(row.requests ?? []),
          ...(row.errors ? [`Console errors: ${row.errors}`] : []),
          ...Object.entries(row.actions ?? {}).filter(([, result]) => result === "FAIL").map(([action]) => `Action failed: ${action}`)],
      });
    }
  }

  const latestViews = new Map();
  let reviewedCommit = null;
  for (const file of list("docs/report/visual", /\.csv$/)) {
    for (const row of csvRows(file)) {
      if (!inventory.has(row.slug)) continue;
      if (row.viewport === "phone") row.viewport = "mobile";
      latestViews.set([row.slug, row.viewport, row.locale, row.theme].join(","), row);
      if (row.date && /^[0-9a-f]{7,40}$/i.test(row.commit) && ["PASS", "FAIL"].includes(row.verdict)
        && (!reviewedCommit || row.date >= reviewedCommit.date)) {
        reviewedCommit = { hash: row.commit, date: row.date };
      }
    }
  }
  const viewsByTool = new Map();
  const reviewed = new Set(), visualFail = new Set(), visualPass = new Set(), uncheckedVisual = new Set();
  for (const row of latestViews.values()) {
    if (!viewsByTool.has(row.slug)) viewsByTool.set(row.slug, []);
    viewsByTool.get(row.slug).push(row);
    if (["PASS", "FAIL"].includes(row.verdict)) reviewed.add(row.slug);
    if (row.verdict !== "PASS" && row.verdict !== "NOT APPLICABLE") uncheckedVisual.add(row.slug);
    if (row.verdict !== "FAIL") continue;
    visualFail.add(row.slug);
    addFailure(row.slug, {
      kind: "visual", view: [row.viewport, row.locale, row.theme].filter(Boolean).join(" · "),
      note: row.note, shots: row.screenshot ? [row.screenshot] : [],
    });
  }
  const verified = Object.fromEntries(Object.keys(dimensions).map((key) => [key, 0]));
  for (const [slug, views] of viewsByTool) {
    if (reviewed.has(slug) && !uncheckedVisual.has(slug)) visualPass.add(slug);
    for (const [dimension, [field, value]] of Object.entries(dimensions)) {
      const matching = views.filter((row) => row[field]?.startsWith(value));
      if (matching.some((row) => row.verdict === "PASS")
        && matching.every((row) => ["PASS", "NOT APPLICABLE"].includes(row.verdict))) verified[dimension]++;
    }
  }

  const accuracy = new Map();
  for (const file of list("docs/parallel/reports", /-tools\.csv$/)) {
    for (const row of csvRows(file)) if (inventory.has(row.slug)) accuracy.set(row.slug, row);
  }
  const functional = new Set();
  let correctnessFail = 0;
  for (const [slug, row] of accuracy) {
    if (row.verdict === "PASS") functional.add(slug);
    if (row.verdict === "FAIL") correctnessFail++;
    if (row.verdict === "BLOCKED") blocked.add(slug);
    if (row.verdict === "FAIL" || row.verdict === "BLOCKED") {
      addFailure(slug, {
        kind: row.verdict === "FAIL" ? "correctness" : "blocked",
        note: row.note, oracle: row.oracle, shots: [],
      });
    }
  }
  for (const tool of failures.values()) tool.shots = shots.get(tool.slug) ?? [];
  const complete = [...functional].filter((slug) =>
    captured.has(slug) && reviewed.has(slug) && !visualFail.has(slug) && !autoFail.has(slug) && !blocked.has(slug)).length;
  return {
    total: inventory.size, implemented: [...inventory.values()].filter((row) => row.status === "READY").length,
    captured: captured.size, reviewed: reviewed.size, visualPass: visualPass.size, visualFail: visualFail.size,
    functional: functional.size, correctnessFail, autoFail: autoFail.size, blocked: blocked.size,
    complete, verified, reviewedCommit, failures: [...failures.values()].sort((a, b) => a.slug.localeCompare(b.slug)),
  };
}

// Which inventory groups a task title covers.
const GROUPS = { calculator: "calculator-tools", units: "unit-conversion-tools", datetime: "date-time-tools", text: "text-tools", dev: "developer-tools", sec: "security-privacy-tools", csv: "data-csv-tools", office: "document-office-tools", archive: "file-archive-tools", image: "image-tools", qr: "qr-barcode-tools", audio: "audio-tools", video: "video-tools", datagen: "data-generators", uuid: "uuid-id-generators", PDF: "pdf" };

function engineering() {
  try { return buildMetrics(root); } catch (error) { console.error(error); return null; }
}

function engineeringSection(m) {
  if (!m) return `<h2 id="engineering">Engineering metrics</h2><p>UNKNOWN (metrics could not be computed)</p>`;
  const f = m.functionalCorrectness, tr = m.translation, d = m.knownDefects, a = m.automatedTests, p = m.progress;
  const n = (v) => (typeof v === "number" ? v.toLocaleString("en") : v);
  const pc = (v) => (typeof v === "number" ? `${v}%` : v);
  const partial = tr.families.filter((x) => x.state !== "done").map((x) => `${x.report} ${x.family}: ${x.state}`);
  const rows = [
    ["Implementation", pc(m.implementation.percent), `${n(m.implementation.implemented)} of ${n(m.tools.total)} tools exposed; ${m.implementation.basis}`],
    ["Functional correctness", pc(f.percentPass), `PASS ${n(f.PASS)}, NOT TESTED ${n(f["NOT TESTED"])}, PENDING ${n(f.PENDING)}, BLOCKED ${n(f.BLOCKED)}, FAIL ${n(f.FAIL)}, PARTIAL ${n(f.PARTIAL)}, no row ${n(f.noRow)}; per-tool rate ${f.toolsPerHour}`],
    ["Automated testing", a.passed === UNKNOWN_TEXT ? UNKNOWN_TEXT : `${n(a.passed)} passed, ${n(a.failed)} failed`, `checkpoint ${a.checkpoint} at ${a.at}; these do not replace per-tool verification`],
    ["Translation (Khmer)", `${tr.done}/${tr.reports} reports done`, `string-level coverage ${tr.stringLevelCoveragePercent}${partial.length ? `; not done: ${partial.join("; ")}` : ""}; ${tr.note}`],
    ["Known defects", `${n(d.openBugRows)} open, ${n(d.failTools)} FAIL tools`, Object.entries(d.byStatus).map(([k, v]) => `${k} ${v}`).join(", ")],
    ["Owner visual review", m.ownerVisualReview.state, "never counted as passed"],
    ["Task throughput", `${p.doneTasksPerHour24h}/h (24 h), ${p.doneLastHour} in the last hour`, `ETA ${p.eta.hours === UNKNOWN_TEXT ? UNKNOWN_TEXT : p.eta.hours + " h"} for ${p.eta.scope}; ${p.eta.assumption}`],
  ];
  return `<h2 id="engineering">Engineering metrics</h2><div class="scroll" tabindex="0" role="region" aria-label="Engineering metrics"><table><tr><th>Area<th>Value<th>Detail</tr>${rows.map((r) => `<tr><td>${esc(r[0])}<td><b>${esc(r[1])}</b><td>${esc(r[2])}</tr>`).join("")}</table></div><p>Generated ${esc(m.generatedAt)}. Read-only; also in docs/report/engineering-metrics.json.</p>`;
}

function state() {
  const counts = JSON.parse(read("docs/parallel/coverage.json") || '{"counts":{}}').counts;
  const tasks = read(".ai/work/tasks/QUEUE.tsv").split("\n").filter((l) => /^[WFV]\d/.test(l)).map((l) => {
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
    let alive = Number(pid) > 0 ? true : null;
    if (alive) {
      try { process.kill(Number(pid), 0); } catch (error) { alive = error.code === "ESRCH" ? false : null; }
    }
    return { id, owner: tasks.find((t) => t.id === id)?.owner, alive, age: Math.round(Date.now() / 1000 - Number(at)) };
  }) : [];
  const sup = JSON.parse(read("docs/parallel/supervisor.json") || "{}");
  const history = read("docs/parallel/supervisor-history.log").trim().split("\n").slice(-15).reverse();
  const perProvider = Object.keys(sup.target ?? {}).map((ai) => ({
    ai, active: sup.active[ai], target: sup.target[ai], capacity: sup.capacity[ai], reason: sup.reasons[ai],
    done: done.filter((t) => t.owner === ai).length, rate: hours > 0.05 ? done.filter((t) => t.owner === ai).length / hours : 0,
  }));
  return {
    engineering: engineering(), evidence: evidence(), host: { cpuUsage, memory: memory(), swap: swap() },
    commit: command("git", ["log", "-1", "--format=%h %s"]), sup, history, perProvider, tasks, done, rate, workers, total: sum(tasks), implemented: sum(done), verified: sum(tasks.filter((t) => t.verified)) };
}

const text = {
  "Claude share of done tasks": "ចំណែកការងារដែល Claude បានបញ្ចប់",
  "Codex share of done tasks": "ចំណែកការងារដែល Codex បានបញ្ចប់",
  "Groups done": "ក្រុមដែលបានបញ្ចប់",
  "Speed": "ល្បឿន",
  "Time left (implementation)": "ពេលវេលានៅសល់សម្រាប់អនុវត្ត",
  "Last checkpoint": "កំណត់ត្រាវឌ្ឍនភាពចុងក្រោយ",
  "Provider workload": "បន្ទុកការងារតាមអ្នកផ្តល់សេវា",
  "Worker assignments": "ការចាត់តាំងភ្នាក់ងារ",
  "Task queue": "បញ្ជីការងាររង់ចាំ",
  "Provider": "អ្នកផ្តល់សេវា",
  "Workers": "ភ្នាក់ងារ",
  "Capacity left": "សមត្ថភាពនៅសល់",
  "State": "ស្ថានភាព",
  "Worker": "ភ្នាក់ងារ",
  "Task": "កិច្ចការ",
  "Heartbeat": "សញ្ញាដំណើរការ",
  "Status": "ស្ថានភាព",
  "Owner": "អ្នកទទួលខុសត្រូវ",
  "Tools": "ឧបករណ៍",
  "Verified": "បានផ្ទៀងផ្ទាត់",
  "Group": "ក្រុម",
  "Note": "កំណត់ចំណាំ",
  "Fallback history": "ប្រវត្តិការប្តូរភ្នាក់ងារ",
  "ShadowTools progress": "វឌ្ឍនភាព ShadowTools",
  "Tools discovered": "ឧបករណ៍ដែលបានរកឃើញ",
  "Implemented": "ឧបករណ៍ដែលបានអនុវត្ត",
  "Correctness passed": "លទ្ធផលត្រឹមត្រូវ",
  "Correctness failed": "លទ្ធផលមិនត្រឹមត្រូវ",
  "Screenshots captured": "បានថតរូបអេក្រង់",
  "Visually reviewed": "បានពិនិត្យទិដ្ឋភាព",
  "Visual passed": "ទិដ្ឋភាពបានឆ្លង",
  "Visual failed": "ទិដ្ឋភាពមិនបានឆ្លង",
  "Browser run failed": "ការសាកល្បងក្នុងកម្មវិធីរុករកបានបរាជ័យ",
  "English verified": "បានផ្ទៀងផ្ទាត់ភាសាអង់គ្លេស",
  "Khmer verified": "បានផ្ទៀងផ្ទាត់ភាសាខ្មែរ",
  "Desktop verified": "បានផ្ទៀងផ្ទាត់លើកុំព្យូទ័រ",
  "Tablet verified": "បានផ្ទៀងផ្ទាត់លើថេប្លេត",
  "Mobile verified": "បានផ្ទៀងផ្ទាត់លើទូរសព្ទ",
  "Fully completed": "បានបញ្ចប់ទាំងស្រុង",
  "Remaining tools": "ឧបករណ៍ដែលនៅសល់",
  "Blocked tools": "ឧបករណ៍ដែលជាប់គាំង",
  "CPU utilization": "ការប្រើប្រាស់ CPU",
  "RAM used": "RAM ដែលបានប្រើ",
  "Swap used / total": "Swap ដែលបានប្រើ / សរុប",
  "Latest Git commit": "Git commit ចុងក្រោយ",
  "Latest recorded review commit": "Commit ចុងក្រោយក្នុងកំណត់ត្រាពិនិត្យ",
  "Unavailable": "មិនមានទិន្នន័យ",
  "Tool failures": "បញ្ហាឧបករណ៍",
  "Search by tool, category or evidence": "ស្វែងរកតាមឧបករណ៍ ប្រភេទ ឬភស្តុតាង",
  "Failure type": "ប្រភេទបញ្ហា",
  "All failures": "បញ្ហាទាំងអស់",
  "Correctness": "ភាពត្រឹមត្រូវ",
  "Browser": "កម្មវិធីរុករក",
  "Visual": "ទិដ្ឋភាព",
  "Blocked": "ជាប់គាំង",
  "Apply filters": "អនុវត្តតម្រង",
  "Export results": "នាំចេញលទ្ធផល",
  "Matching tools": "ឧបករណ៍ដែលត្រូវគ្នា",
  "No matching tools": "គ្មានឧបករណ៍ដែលត្រូវគ្នា",
  "Reference answer": "ចម្លើយយោង",
  "Expected": "លទ្ធផលរំពឹងទុក",
  "Actual": "លទ្ធផលជាក់ស្តែង",
  "Screenshot paths": "ទីតាំងឯកសាររូបថតអេក្រង់",
  "Other captures for this tool": "រូបថតអេក្រង់ផ្សេងទៀតសម្រាប់ឧបករណ៍នេះ",
  "No screenshot recorded": "គ្មានរូបថតអេក្រង់ក្នុងកំណត់ត្រា",
  "Previous": "មុន",
  "Next": "បន្ទាប់",
};

const UNKNOWN_TEXT = "UNKNOWN";
const kinds = { correctness: "Correctness", browser: "Browser", visual: "Visual", blocked: "Blocked" };
const PAGE_SIZE = 25;

function filterFailures(failures, params) {
  const query = (params.get("q") ?? "").trim().slice(0, 200);
  const kind = Object.hasOwn(kinds, params.get("kind")) ? params.get("kind") : "";
  const keywords = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = failures.flatMap((tool) => {
    const details = tool.details.filter((entry) => !kind || entry.kind === kind);
    const searchable = [tool.slug, tool.name, tool.category, JSON.stringify(details), ...tool.shots].join(" ").toLowerCase();
    return details.length && keywords.every((word) => searchable.includes(word)) ? [{ ...tool, details }] : [];
  });
  return { query, kind, matches };
}

function failureSection({ query, kind, matches }, params, lang, t) {
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const pageNumber = Math.min(pages, Math.max(1, Number.parseInt(params.get("page"), 10) || 1));
  const links = new URLSearchParams({ lang, q: query, kind });
  const pageLink = (number) => `?${new URLSearchParams({ lang, q: query, kind, page: number })}#failures`;
  const fields = [["oracle", "Reference answer"], ["expected", "Expected"], ["actual", "Actual"]];
  const value = (data) => esc(typeof data === "object" ? JSON.stringify(data) : data);
  const paths = (items) => `<ul>${items.map((item) => `<li><code>${esc(item)}</code></li>`).join("")}</ul>`;
  const rows = matches.slice((pageNumber - 1) * PAGE_SIZE, pageNumber * PAGE_SIZE).map((tool) => `
    <details><summary><strong>${esc(tool.name || tool.slug)}</strong><br>
      <small>${esc(tool.slug)} · ${esc(tool.category)} · ${[...new Set(tool.details.map(({ kind }) => t(kinds[kind])))].join(" / ")}</small>
    </summary>
    ${tool.details.map((entry) => `<article>
      <h3>${t(kinds[entry.kind])}${entry.view ? ` · ${esc(entry.view)}` : ""}</h3>
      ${entry.note ? `<p>${esc(entry.note)}</p>` : ""}
      ${fields.filter(([key]) => entry[key] != null && entry[key] !== "").map(([key, label]) =>
        `<p><strong>${t(label)}</strong><br>${value(entry[key])}</p>`).join("")}
      ${entry.diagnostics?.length ? `<ul>${entry.diagnostics.map((item) => `<li>${value(item)}</li>`).join("")}</ul>` : ""}
      ${entry.shots.length ? `<p>${t("Screenshot paths")}</p>${paths(entry.shots)}`
        : tool.shots.length ? `<p>${t("Other captures for this tool")}</p>${paths(tool.shots)}`
        : `<p>${t("No screenshot recorded")}</p>`}
    </article>`).join("")}</details>`).join("");
  return `<section aria-labelledby="failures">
    <h2 id="failures">${t("Tool failures")}</h2>
    <form method="get" action="/#failures">
      <input type="hidden" name="lang" value="${lang}">
      <label>${t("Search by tool, category or evidence")}<input name="q" type="search" value="${esc(query)}" maxlength="200"></label>
      <label>${t("Failure type")}<select name="kind"><option value="">${t("All failures")}</option>
      ${Object.entries(kinds).map(([key, label]) => `<option value="${key}"${key === kind ? " selected" : ""}>${t(label)}</option>`).join("")}
      </select></label>
      <button type="submit">${t("Apply filters")}</button>
    </form>
    <p>${t("Matching tools")} <strong>${matches.length}</strong> · <a href="/failures.json?${esc(links)}" download="tool-failures.json">${t("Export results")}</a></p>
    ${rows || `<p>${t("No matching tools")}</p>`}
    ${pages > 1 ? `<nav aria-label="${t("Tool failures")}">
      ${pageNumber > 1 ? `<a href="${esc(pageLink(pageNumber - 1))}">${t("Previous")}</a>` : ""}
      <span>${pageNumber} / ${pages}</span>
      ${pageNumber < pages ? `<a href="${esc(pageLink(pageNumber + 1))}">${t("Next")}</a>` : ""}
    </nav>` : ""}
  </section>`;
}

function page(s, params) {
  const lang = params.get("lang") === "km" ? "km" : "en";
  const t = (label) => lang === "km" ? (text[label] ?? label) : label;
  const switchLanguage = new URLSearchParams(params);
  switchLanguage.set("lang", lang === "en" ? "km" : "en");
  const left = s.tasks.length - s.done.length;
  const checkpoint = existsSync(`${root}.ai/MEMORY.md`) ? statSync(`${root}.ai/MEMORY.md`).mtime.toLocaleString() : "-";
  const e = s.evidence;
  const share = (ai) => (s.done.length ? `${Math.round((s.done.filter((t) => t.owner === ai).length / s.done.length) * 100)}%` : "-");
  const cards = [
    ["Claude share of done tasks", share("claude")], ["Codex share of done tasks", share("codex")],
    ["Tools discovered", e.total], ["Implemented", e.implemented],
    ["Correctness passed", e.functional], ["Correctness failed", e.correctnessFail],
    ["Screenshots captured", e.captured], ["Visually reviewed", e.reviewed],
    ["Visual passed", e.visualPass], ["Visual failed", e.visualFail], ["Browser run failed", e.autoFail],
    ["English verified", e.verified.english], ["Khmer verified", e.verified.khmer],
    ["Desktop verified", e.verified.desktop], ["Tablet verified", e.verified.tablet], ["Mobile verified", e.verified.mobile],
    ["Fully completed", e.complete], ["Remaining tools", e.total - e.complete], ["Blocked tools", e.blocked],
    ["Groups done", `${s.done.length}/${s.tasks.length}`], ["Speed", s.rate ? `${s.rate.toFixed(1)} groups/h` : "-"],
    ["Time left (implementation)", s.rate ? `${Math.ceil((left / s.rate) * 60)} min` : "-"],
    ["CPU utilization", s.host.cpuUsage == null ? t("Unavailable") : `${s.host.cpuUsage}%`],
    ["RAM used", `${s.host.memory}%`], ["Swap used / total", s.host.swap ?? t("Unavailable")],
    ["Last checkpoint", checkpoint], ["Latest Git commit", s.commit || t("Unavailable")],
    ["Latest recorded review commit", e.reviewedCommit ? `${e.reviewedCommit.hash} · ${e.reviewedCommit.date}` : t("Unavailable")],
  ];
  const inApp = s.tasks.filter((t) => t.status === "active" && !s.workers.some((w) => w.id === t.id)).map((t) => `<tr><td>${esc(t.owner)}</td><td>${esc(t.id)}</td><td>assigned (in-app agent)</td><td>since ${esc(t.at)}</td></tr>`).join("");
  const workers = inApp + s.workers.map((w) => `<tr><td>${esc(w.owner ?? "?")}</td><td>${esc(w.id)}</td><td>${w.alive === null ? "unconfirmed" : w.alive ? "working" : "gone"}</td><td>${w.age}s ago</td></tr>`).join("") || "<tr><td colspan=4>No active worker</td></tr>";
  const providers = s.perProvider.map((p) => `<tr><td>${esc(p.ai)}</td><td>${esc(p.active)} of ${esc(p.target)}</td><td>${esc(p.capacity ?? "not measurable")}${p.capacity == null ? "" : "%"}</td><td>${p.done}</td><td>${p.rate ? p.rate.toFixed(1) + "/h" : "-"}</td><td>${esc(p.reason || "available")}</td></tr>`).join("") || "<tr><td colspan=6>Supervisor not running</td></tr>";
  const countdown = (epoch) => { if (!epoch) return "UNKNOWN"; const m = Math.round((epoch * 1000 - Date.now()) / 60000); return m <= 0 ? "reset due" : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}m`; };
  const pct = (v) => (v === null || v === undefined ? "UNKNOWN" : `${v}%`);
  const profiles = Object.entries(s.sup.profiles ?? {}).map(([id, r]) => `<tr><td>${esc(id)}</td><td>${r.auth === true ? "signed in" : r.auth === false ? "signed out" : "UNKNOWN"}</td><td>${esc(r.plan ?? "UNKNOWN")}</td><td>${pct(r.usedPrimary === null || r.usedPrimary === undefined ? null : 100 - r.usedPrimary)} left (5 h), resets in ${countdown(r.resetsPrimary)}</td><td>${pct(r.usedSecondary === null || r.usedSecondary === undefined ? null : 100 - r.usedSecondary)} left (weekly), resets in ${countdown(r.resetsSecondary)}</td><td>${esc(s.sup.active?.[id] ?? 0)} of ${esc(s.sup.target?.[id] ?? 0)}</td><td>${esc(s.sup.reasons?.[id] || (r.allowed === false ? "blocked" : "available"))}</td><td>${esc(r.lastOk ?? "never")}</td></tr>`).join("") || "<tr><td colspan=8>UNKNOWN</td></tr>";
  const mc = s.sup.machine ?? {};
  const machineLine = `Agents ${s.sup.scale?.totalActive ?? "UNKNOWN"} active of ${s.sup.scale?.allowedTotal ?? "UNKNOWN"} allowed (max ${s.sup.scale?.max ?? 10}) · in-app Claude ${s.sup.scale?.claudeActive ?? "UNKNOWN"} · CPU ${pct(mc.cpuPercent)} · load ${mc.load ?? "UNKNOWN"}/${mc.cores ?? "?"} · memory free ${pct(mc.memoryFreePercent)} · swap ${mc.swapUsedMB ?? "UNKNOWN"} MB (${mc.swapDeltaMB ?? 0} MB since last sample) · disk free ${mc.diskFreeGB ?? "UNKNOWN"} GB · thermal limit ${mc.thermalLimit ?? "none reported"} · GPU not used (remote inference) · tasks done last hour ${s.sup.done?.lastHour ?? "UNKNOWN"}, last 24 h ${s.sup.done?.last24h ?? "UNKNOWN"}`;
  const scaleLog = (() => { try { return readFileSync(root + "docs/parallel/scale-history.log", "utf8").trim().split("\n").slice(-8).reverse().map((l) => `<li>${esc(l)}</li>`).join(""); } catch { return ""; } })();
  const history = s.history.map((h) => `<li>${esc(h)}</li>`).join("");
  const list = (items, line) => `<ul>${(items ?? []).map((i) => `<li>${esc(line(i))}</li>`).join("") || "<li>none</li>"}</ul>`;
  const dispatching = `<h2>Claude tasks to dispatch now</h2>${list(s.sup.dispatch, (d) => `${d.id}: ${d.title} (${d.reason})`)}<h2>Idle slots</h2>${list(s.sup.idle, (i) => `slot ${i.slot} (${i.for}): ${i.reason}`)}`;
  const rows = s.tasks.map((t) => `<tr class="${esc(t.status)}"><td>${t.id}</td><td>${esc(t.status)}</td><td>${esc(t.owner)}</td><td>${t.tools || ""}</td><td>${t.verified ? "yes" : "no"}</td><td>${esc(t.title.replace("UI/UX pass: ", ""))}</td><td>${esc(t.note === "-" ? "" : t.note)}</td></tr>`).join("");
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t("ShadowTools progress")}</title>
<style>
:root { color-scheme: light dark; --border: color-mix(in srgb, CanvasText 24%, Canvas); }
* { box-sizing: border-box; }
body { font: 14px/1.55 system-ui, sans-serif; margin: clamp(12px, 3vw, 24px); overflow-wrap: anywhere; }
header, nav { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
header { justify-content: space-between; }
h1, h2, h3 { font-weight: 600; }
h1 { margin-block: 0 16px; }
h2 { margin-block: 24px 12px; }
.c { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); gap: 12px; }
.c div, details { border: 1px solid var(--border); border-radius: 12px; padding: 12px; }
.c b { display: block; font-size: 18px; font-weight: 500; font-variant-numeric: tabular-nums; }
form { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; }
form label { display: grid; gap: 4px; }
form label:first-of-type { flex: 1 1 230px; }
input, select, button { min-height: 44px; max-width: 100%; font: inherit; }
input, select { width: 100%; }
details, nav { margin-block: 8px; }
summary { cursor: pointer; min-height: 44px; }
summary strong, article strong { font-weight: 500; }
small { font-size: 12px; }
article { border-top: 1px solid var(--border); margin-top: 12px; }
article h3 { font-size: 14px; }
.scroll { overflow-x: auto; margin-top: 16px; }
table { border-collapse: collapse; width: 100%; min-width: 36rem; }
td, th { border-bottom: 1px solid var(--border); padding: 6px 8px; text-align: left; }
.active td { font-weight: 500; }
</style></head><body>
<header><h1>${t("ShadowTools progress")}</h1><a href="?${esc(switchLanguage)}" lang="${lang === "en" ? "km" : "en"}">${lang === "en" ? "ខ្មែរ" : "English"}</a></header>
<main><div class="c">${cards.map(([label, value]) => `<div>${t(label)}<b>${esc(value)}</b></div>`).join("")}</div>
${engineeringSection(s.engineering)}
${failureSection(filterFailures(s.evidence.failures, params), params, lang, t)}
<div class="scroll" tabindex="0" role="region" aria-label="${t("Provider workload")}"><table><tr><th>${t("Provider")}<th>${t("Workers")}<th>${t("Capacity left")}<th>${t("Groups done")}<th>${t("Speed")}<th>${t("State")}</tr>${providers}</table></div>
<h2>Codex profiles</h2><div class="scroll" tabindex="0" role="region" aria-label="Codex profiles"><table><tr><th>Profile<th>Sign-in<th>Plan<th>Session limit<th>Weekly limit<th>Workers<th>State<th>Last successful run</tr>${profiles}</table></div>
<p>${esc(machineLine)}</p>${dispatching}${scaleLog ? `<h2>Scaling history</h2><ul>${scaleLog}</ul>` : ""}
<div class="scroll" tabindex="0" role="region" aria-label="${t("Worker assignments")}"><table><tr><th>${t("Worker")}<th>${t("Task")}<th>${t("State")}<th>${t("Heartbeat")}</tr>${workers}</table></div>
<div class="scroll" tabindex="0" role="region" aria-label="${t("Task queue")}"><table><tr><th>${t("Task")}<th>${t("Status")}<th>${t("Owner")}<th>${t("Tools")}<th>${t("Verified")}<th>${t("Group")}<th>${t("Note")}</tr>${rows}</table></div>
<h2>${t("Fallback history")}</h2><ul>${history}</ul></main>
<script>
const filters = document.querySelector("form");
const initial = new URLSearchParams(new FormData(filters)).toString();
setInterval(() => {
  const editing = filters.contains(document.activeElement) || document.querySelector("details[open]");
  const changed = new URLSearchParams(new FormData(filters)).toString() !== initial;
  if (!document.hidden && !editing && !changed) location.reload();
}, 15000);
</script></body></html>`;
}

const port = Number(process.env.DASHBOARD_PORT || 3999);
createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (!["/", "/state.json", "/failures.json"].includes(url.pathname)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const current = state();
    res.setHeader("cache-control", "no-store");
    if (url.pathname === "/") {
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.end(page(current, url.searchParams));
    } else {
      res.setHeader("content-type", "application/json; charset=utf-8");
      if (url.pathname === "/failures.json") {
        res.setHeader("content-disposition", 'attachment; filename="tool-failures.json"');
        res.end(JSON.stringify(filterFailures(current.evidence.failures, url.searchParams).matches));
      } else {
        res.end(JSON.stringify(current));
      }
    }
  } catch (error) {
    console.error(error);
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end("Dashboard evidence is temporarily unavailable.");
  }
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
