/* Writes docs/report/control/test-evidence.json (contract: docs/parallel/BRIEF_TESTING.md):
     node scripts/report/export-test-evidence.mjs
   Verdicts: docs/parallel/reports/*tools.csv, latest row per slug exactly as engineering-metrics.mjs picks it, with one
   difference: a PASS obtained from a browser run or a visual look is not an automated pass (owner reviews those), so the
   latest non-browser row is used instead, else NOT_TESTED. Results of run-tool-tests.mjs (test-runs.json) win when newer. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectInputs, parseCsv } from "./engineering-metrics.mjs";

export const EVIDENCE = "docs/report/control/test-evidence.json";
export const RUNS = "docs/report/control/test-runs.json";
const REPORTS = "docs/parallel/reports/";
const SRC = "learning-mode/frontend/src/";
const STATUS = { PASS: "PASSED", FAIL: "FAILED", PARTIAL: "PARTIAL", BLOCKED: "BLOCKED", "NOT TESTED": "NOT_TESTED", PENDING: "NOT_TESTED" };
const BROWSER_RUN = /\b(real|headless)[ -](headless[ -])?chrome|verify-[\w-]*ui\.mjs|visual (review|check)|screenshot|result images?\b|playwright run/i;

export const isBrowserEvidence = (oracle, note) => BROWSER_RUN.test(`${oracle} | ${note}`);

/** slug -> { rows: [{verdict, oracle, note, file}] } in metrics order (oldest first). */
export function verdictRows(reports) {
  const bySlug = new Map();
  for (const f of [...reports].sort((a, b) => a.mtime - b.mtime || a.file.localeCompare(b.file))) {
    const rows = parseCsv(f.text);
    const head = rows.shift() ?? [];
    const at = (name) => head.indexOf(name);
    if (at("slug") < 0 || at("verdict") < 0) {
      console.warn(`warning: ${f.file} has no slug/verdict header row, none of its rows are counted`);
      continue;
    }
    for (const r of rows) {
      const slug = r[at("slug")];
      if (!slug) continue;
      if (!bySlug.has(slug)) bySlug.set(slug, []);
      bySlug.get(slug).push({ verdict: (r[at("verdict")] ?? "").trim().toUpperCase(), oracle: r[at("oracle")] ?? "", note: r[at("note")] ?? "", file: f.file, mtime: f.mtime });
    }
  }
  return bySlug;
}

/** The row that counts as automated evidence and its status. */
export function judge(rows = []) {
  const usable = rows.filter((r) => !(r.verdict === "PASS" && isBrowserEvidence(r.oracle, r.note)));
  const row = usable.at(-1);
  if (!row) return { row: rows.at(-1), status: "NOT_TESTED", reason: rows.length ? "browser-run evidence only (deferred to owner)" : "no verdict row" };
  if (row.verdict === "PASS" && !row.oracle.trim() && !row.note.trim()) return { row, status: "NOT_TESTED", reason: "PASS without any recorded oracle" };
  return { row, status: STATUS[row.verdict] ?? "NOT_TESTED" };
}

export function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? (e.name === "node_modules" ? [] : listFiles(p)) : [p];
  }).sort();
}

const isSource = (f) => !/__tests__|\.test\.|\.d\.ts$/.test(f);
const isKhmer = (f) => /(^|[-/])(kh|km)([-.]|\/)|-kh\.|names-kh/.test(f.split("/src/").pop());

/** Returns slug => {logic, ui, khmer}: hashes of only the sources that slug depends on. */
export function fingerprinter(root) {
  const src = path.join(root, SRC);
  const cache = new Map();
  const read = (f) => {
    if (!cache.has(f)) cache.set(f, readFileSync(f, "utf8").replace(/\r\n/g, "\n"));
    return cache.get(f);
  };
  const hash = (files) => {
    const h = createHash("sha256");
    for (const f of [...new Set(files)].sort()) h.update(path.relative(root, f)).update("\0").update(read(f)).update("\0");
    return h.digest("hex").slice(0, 16);
  };
  const resolve = (from, spec) => {
    const base = spec.startsWith("@/") ? path.join(src, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
    if (!base) return null;
    return [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")].find((c) => /\.(tsx?|json)$/.test(c) && existsSync(c)) ?? null;
  };
  // Imports followed only inside tools/ and lib/: translations and UI have their own fingerprints.
  const followed = (f) => (f.startsWith(path.join(src, "tools/")) || f.startsWith(path.join(src, "lib/"))) && !/client\/(slugs|index)\.ts$/.test(f);
  const closure = (seeds) => {
    const seen = new Set(seeds);
    for (const f of seen) {
      for (const m of read(f).matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
        const t = resolve(f, m[1]);
        if (t && followed(t) && !isKhmer(t)) seen.add(t);
      }
    }
    return [...seen];
  };

  const categories = new Map(); // slug -> category slug
  const slugsFile = path.join(src, "tools/client/slugs.ts");
  if (existsSync(slugsFile)) {
    for (const m of read(slugsFile).matchAll(/"([a-z0-9-]+)":\s*\[([^\]]*)\]/g)) {
      for (const s of m[2].matchAll(/"([a-z0-9-]+)"/g)) categories.set(s[1], m[1]);
    }
  }
  const dirs = new Map(); // category slug -> directory of its engines
  const indexFile = path.join(src, "tools/client/index.ts");
  if (existsSync(indexFile)) {
    for (const m of read(indexFile).matchAll(/"([a-z0-9-]+)":\s*\(\)\s*=>\s*import\("\.\/([\w-]+)"\)/g)) dirs.set(m[1], m[2]);
  }

  const groups = new Map();
  const group = (category) => {
    if (!groups.has(category)) {
      const dir = dirs.get(category);
      const files = listFiles(path.join(src, dir ? `tools/client/${dir}` : "tools/pdf")).filter((f) => /\.(tsx?|json|txt)$/.test(f) && isSource(f));
      const logic = files.filter((f) => !isKhmer(f));
      const mentions = new Map();
      for (const f of logic) {
        if (/\/index\.ts$/.test(f)) continue;
        for (const m of read(f).matchAll(/["'`]([a-z0-9]+(?:-[a-z0-9]+)+)["'`]/g)) {
          if (!mentions.has(m[1])) mentions.set(m[1], []);
          mentions.get(m[1]).push(f);
        }
      }
      // Category dictionaries plus the shared engine vocabulary; the global kh.json is left out on purpose,
      // otherwise any admin label would invalidate the Khmer result of every tool.
      const parts = listFiles(path.join(src, "i18n/messages/parts")).filter((f) => {
        const n = path.basename(f);
        return n.endsWith(".kh.json") && (/^(engine-messages|report-words|option-terms)\./.test(n)
          || (category && (n.startsWith(`${category}.`) || n.startsWith(`${category}-`))) || (dir && n.startsWith(`${dir}-`))
          || (dir === "datagen" && n.startsWith("data-gen.")));
      });
      groups.set(category, { logic, mentions, khmer: hash([...files.filter(isKhmer), ...parts]), seedCache: new Map() });
    }
    return groups.get(category);
  };

  const uiFiles = ["workspace", "components/custom", "components/shared", "components/tools", "components/ui"]
    .flatMap((d) => listFiles(path.join(src, d))).filter((f) => /\.(tsx?|css)$/.test(f) && isSource(f));
  uiFiles.push(...[path.join(src, "styles/globals.css"), path.join(src, "../tailwind.config.ts")].filter(existsSync));
  const ui = hash(uiFiles);

  return (slug) => {
    const g = group(categories.get(slug) ?? "");
    // A slug that no file spells out (generated names) depends on the whole category.
    const seeds = g.mentions.get(slug) ?? g.logic;
    const key = seeds.join("|");
    if (!g.seedCache.has(key)) g.seedCache.set(key, hash(closure(seeds)));
    return { logic: g.seedCache.get(key), ui, khmer: g.khmer };
  };
}

/** file name -> {commit, at} of the last commit touching each report; uncommitted files are absent. */
function reportCommits(root) {
  const out = new Map();
  try {
    const git = (...a) => execFileSync("git", ["-C", root, ...a], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
    let head = null;
    for (const line of git("log", "--format=@%H %cI", "--name-only", "--", REPORTS).split("\n")) {
      if (line.startsWith("@")) { const [commit, at] = line.slice(1).split(" "); head = { commit, at }; }
      else if (line && !out.has(path.basename(line))) out.set(path.basename(line), head);
    }
    for (const line of git("status", "--porcelain", "--", REPORTS).split("\n")) if (line) out.delete(path.basename(line.slice(3)));
  } catch {}
  return out;
}

export function headCommit(root) {
  try { return execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
}

export const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return fallback; } };

export function buildEvidence(root, { now = Date.now() } = {}) {
  const inputs = collectInputs(root);
  const rows = verdictRows(inputs.tools);
  const commits = reportCommits(root);
  const head = headCommit(root);
  const runs = readJson(path.join(root, RUNS), {});
  const previous = new Map((readJson(path.join(root, EVIDENCE), {}).tools ?? []).map((t) => [t.slug, t]));
  const fingerprints = fingerprinter(root);
  const slugs = [...new Set(inputs.inventory.map((r) => r.slug).filter(Boolean))].sort();

  const tools = slugs.map((slug) => {
    const { row, status, reason } = judge(rows.get(slug));
    const source = row ? REPORTS + row.file : "";
    const note = [reason, row?.oracle, row?.note].filter(Boolean).join(" | ").slice(0, 500);
    let entry = { slug, status, source, note, testedAt: null, gitCommit: null };
    if (row && !reason) {
      const old = previous.get(slug);
      if (old && old.testedAt && old.status === status && old.source === source && old.note === note) {
        entry = { ...entry, testedAt: old.testedAt, gitCommit: old.gitCommit };
      } else {
        const c = commits.get(row.file);
        entry = { ...entry, testedAt: new Date(c?.at ?? row.mtime).toISOString(), gitCommit: c?.commit ?? head };
      }
    }
    const run = runs[slug];
    if (run && (!entry.testedAt || run.testedAt > entry.testedAt)) entry = { slug, ...run };
    return { ...entry, fingerprints: fingerprints(slug) };
  });
  return { generatedAt: new Date(now).toISOString(), gitCommit: head, tools };
}

export function writeAtomic(file, text) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
}

export function writeEvidence(root, evidence = buildEvidence(root)) {
  const { tools, ...head } = evidence; // one tool per line keeps diffs readable
  writeAtomic(path.join(root, EVIDENCE), `${JSON.stringify(head).slice(0, -1)},"tools":[\n${tools.map((t) => JSON.stringify(t)).join(",\n")}\n]}\n`);
  return evidence;
}

export const countStatuses = (tools) => tools.reduce((c, t) => ({ ...c, [t.status]: (c[t.status] ?? 0) + 1 }), {});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { tools } = writeEvidence(fileURLToPath(new URL("../../", import.meta.url)));
  console.log(`${EVIDENCE}: ${tools.length} tools ${JSON.stringify(countStatuses(tools))}`);
}
