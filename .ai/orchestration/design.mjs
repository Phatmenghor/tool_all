/* Design coverage registry: `node .ai/orchestration/design.mjs status|scan [--json]`. Counts come from code and existing reports only. */
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const FE = "learning-mode/frontend";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const GROUPS = [["01", "Design system"], ["02", "Shared components"], ["03", "Homepage and navigation"], ["04", "Authentication"], ["05", "Tool catalog"], ["06", "Tool interfaces"], ["07", "User account"], ["08", "Administration"], ["09", "System states"]];

const exists = (root, p) => existsSync(join(root, p));
function walk(dir, pred, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, pred, out); else if (pred(e)) out.push(p);
  }
  return out;
}
const readJson = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const parseCsv = (p) => readFileSync(p, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map((l) => l.split(","));

function routeOf(root, file) {
  const rel = relative(join(root, FE, "src/app"), dirname(file)).split("\\").join("/");
  return "/" + rel.split("/").filter((s) => s && !/^\(.*\)$/.test(s)).join("/");
}

function toolSource(root) {
  const m = readJson(join(root, FE, "src/tools/client-manifest.json"));
  if (Array.isArray(m)) return { count: m.length, source: `${FE}/src/tools/client-manifest.json` };
  return { count: null, source: "unknown" };
}

function reportCounts(root) {
  let functional = { value: null, source: "unknown" }, visual = { value: null, source: "unknown" };
  const csv = join(root, "docs/report/ShadowTools_Tool_Test_Status.csv");
  if (existsSync(csv)) {
    const [h, ...rows] = parseCsv(csv); const i = h.indexOf("automated_status");
    if (i >= 0) functional = { value: rows.filter((r) => r[i] === "PASSED").length, source: "docs/report/ShadowTools_Tool_Test_Status.csv (automated_status=PASSED)" };
  }
  const dir = join(root, "docs/report/visual");
  if (existsSync(dir)) {
    const slugs = new Set(); let files = 0;
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".csv"))) {
      files++; const [h, ...rows] = parseCsv(join(dir, f)); const s = h.indexOf("slug"), v = h.indexOf("verdict");
      if (s < 0 || v < 0) continue;
      for (const r of rows) if (/^(PASS|PASSED|REVIEWED|OK)$/i.test(r[v])) slugs.add(r[s]);
    }
    if (files) visual = { value: slugs.size, source: "docs/report/visual/*.csv (distinct slugs with verdict PASS/REVIEWED/OK; 'NOT REVIEWED' excluded)" };
  }
  return { functional, visual };
}

export function scanDesign({ root = ROOT, write = true } = {}) {
  const app = join(root, FE, "src/app");
  const pages = walk(app, (n) => /^page\.(tsx|jsx|ts|js)$/.test(n));
  const routes = pages.map((f) => ({ route: routeOf(root, f), file: relative(root, f).split("\\").join("/") }));
  const pick = (re) => routes.filter((r) => re.test(r.route));
  const scr = (id, name, ref, ok) => ({ id, name, ...(ref.startsWith("/") ? { route: ref } : { component: ref }), state: ok ? "implemented" : "missing", designRef: { stitch: null, figma: null } });
  const comp = (id, name, p) => scr(id, name, p, exists(root, p));
  const g = Object.fromEntries(GROUPS.map(([id, name]) => [id, { id, name, screens: [] }]));
  g["01"].screens = [comp("tokens", "Colour and spacing tokens", `${FE}/src/styles/globals.css`), comp("brand", "Brand logo", `${FE}/src/components/site/brand-logo.tsx`)];
  const ui = join(root, FE, "src/components/ui");
  g["02"].screens = [comp("ui-primitives", `UI primitives (${walk(ui, (n) => /\.tsx$/.test(n)).length} files)`, `${FE}/src/components/ui`), comp("site-components", "Site components", `${FE}/src/components/site`), comp("tool-components", "Tool components", `${FE}/src/components/tools`)];
  const addRoutes = (grp, re) => pick(re).forEach((r) => g[grp].screens.push({ id: r.route, name: r.route, route: r.route, state: "implemented", designRef: { stitch: null, figma: null } }));
  addRoutes("03", /^\/$|^\/(privacy|terms)$/);
  g["03"].screens.push(comp("navigation", "Header, navigation and footer", `${FE}/src/components/layout`));
  addRoutes("04", /^\/(login|register|forgot-password)$/);
  addRoutes("05", /^\/(tools|categories|free-api)(\/|$)/);
  addRoutes("07", /^\/(account|profile|favorites)(\/|$)/);
  addRoutes("08", /^\/admin(\/|$)/);
  const states = ["forbidden", "maintenance", "not-found", "error", "loading", "global-error"];
  for (const s of states) {
    const f = walk(app, (n) => new RegExp(`^${s}\\.(tsx|jsx|ts|js)$`).test(n))[0];
    const route = pick(new RegExp(`^/${s}$`))[0];
    g["09"].screens.push(f ? { id: s, name: s, component: relative(root, f).split("\\").join("/"), state: "implemented", designRef: { stitch: null, figma: null } } : route ? { id: s, name: s, route: route.route, state: "implemented", designRef: { stitch: null, figma: null } } : { id: s, name: s, state: "missing", designRef: { stitch: null, figma: null } });
  }
  const tpl = (id, p) => ({ id, component: p, exists: exists(root, p), tools: null, toolsSource: "assigned at runtime by workspace/lib/infer.ts; not computed statically" });
  const templates = [tpl("editor-output", `${FE}/src/workspace/layouts/editor-output.tsx`), tpl("form-result", `${FE}/src/workspace/layouts/form-result.tsx`), tpl("file-batch", `${FE}/src/workspace/layouts/file-batch.tsx`), tpl("pdf-workspace", `${FE}/src/workspace/panels/pdf-workspace.tsx`)].filter((t) => t.exists);
  g["06"].screens = [comp("tool-page", "Tool page route", `${FE}/src/app/(site)/tools/[category]/[tool]`), ...templates.map((t) => ({ id: t.id, name: `Template ${t.id}`, component: t.component, state: "template", designRef: { stitch: null, figma: null } }))];
  for (const k of Object.keys(g)) g[k].screens.forEach((s) => { if (s.state === "implemented" && k === "06" && s.id !== "tool-page") s.state = "template"; });
  const all = Object.values(g).flatMap((x) => x.screens);
  const tools = toolSource(root), rep = reportCounts(root);
  const out = {
    generatedAt: new Date().toISOString(),
    note: "Template coverage is NOT visual verification. Counts are computed from code and existing reports; null means no trustworthy source.",
    groups: GROUPS.map(([id]) => g[id]),
    templates: templates.map(({ exists: _e, ...t }) => t),
    counts: {
      registeredRoutes: routes.length,
      registeredTools: tools.count, registeredToolsSource: tools.source,
      uniqueTemplates: templates.length,
      individuallyDesignedScreens: all.filter((s) => s.designRef && (s.designRef.stitch || s.designRef.figma)).length,
      implementedScreens: all.filter((s) => s.state === "implemented").length,
      functionallyVerifiedTools: rep.functional.value, functionallyVerifiedToolsSource: rep.functional.source,
      visuallyReviewedTools: null, visuallyReviewedToolsSource: "owner review is deferred; nothing counts as visually reviewed until the owner does it",
      aiScreenedToolsWithPassRow: rep.visual.value, aiScreenedToolsSource: rep.visual.source + " (AI screening on older builds, many rows FAIL; NOT a review)",
    },
  };
  if (write) { const f = join(root, ".ai/design/screens.json"); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, compact(out)); }
  return out;
}

function compact(o) {
  const top = Object.entries(o).map(([k, v]) => k === "groups" ? `"groups": [\n${v.map((g) => ` {"id":${JSON.stringify(g.id)},"name":${JSON.stringify(g.name)},"screens":[\n${g.screens.map((x) => "  " + JSON.stringify(x)).join(",\n")}\n ]}`).join(",\n")}\n]` : `"${k}": ${JSON.stringify(v, null, 1)}`);
  return `{\n${top.join(",\n")}\n}\n`;
}

export function designStatus({ root = ROOT } = {}) {
  const f = join(root, ".ai/design/screens.json");
  const reg = readJson(f);
  const local = readJson(join(root, ".ai/config/integrations.local.json"));
  const integ = (k) => {
    const c = local?.[k];
    if (!c) return { configured: false, state: "not configured", readWrite: "unverified", verifiedCapabilities: [] };
    const caps = Array.isArray(c.verifiedCapabilities) ? c.verifiedCapabilities : [];
    return { configured: true, state: "configured", mode: c.mode ?? null, canonicalProjectUrl: c.canonicalProjectUrl || null, lastVerifiedAt: c.lastVerifiedAt ?? null, verifiedCapabilities: caps, readWrite: caps.length && c.lastVerifiedAt ? "claimed in local file; re-test before relying" : "unverified" };
  };
  return {
    screens: reg ? reg.counts : null,
    generatedAt: reg?.generatedAt ?? null,
    integrations: { stitch: integ("stitch"), figma: integ("figma") },
    notes: [reg ? reg.note : "screens.json missing: run `design scan`", "Template coverage is not visual verification."],
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, ...rest] = process.argv.slice(2); const json = rest.includes("--json");
  const r = cmd === "scan" ? scanDesign({ root: ROOT }) : cmd === "status" ? designStatus({ root: ROOT }) : null;
  if (!r) { console.error("usage: design.mjs status|scan [--json]"); process.exit(2); }
  if (json) console.log(JSON.stringify(cmd === "scan" ? r.counts : r, null, 2));
  else { console.log(cmd === "scan" ? "screens.json refreshed" : "design status"); console.log(JSON.stringify(cmd === "scan" ? r.counts : r, null, 2)); }
}
