/* One-time export: builds shadowtools-backend/src/main/resources/catalog/tool-content-seed.json from the frontend's built-in guide copy
 * (src/lib/tool-guide.ts + guide.* messages) for EVERY catalog tool in EN and KH, plus the client engines' input label / placeholder / examples.
 * Run BEFORE deleting tool-guide.ts:  npx tsx scripts/export-tool-content-seed.mjs */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// dynamic imports: tsx resolves the "@/..." aliases from tsconfig.json
const { buildToolGuide } = await import("../src/lib/tool-guide.ts");
const jsonFormatter = (await import("../src/tools/engines/json-formatter.ts")).default;
const caseConverter = (await import("../src/tools/engines/case-converter.ts")).default;
const percentageCalculator = (await import("../src/tools/engines/percentage-calculator.ts")).default;

const here = path.dirname(fileURLToPath(import.meta.url));
const CATALOG = process.env.CATALOG_DIR || path.resolve(here, "../../shadowtools-backend/src/main/resources/catalog");
const OUT = path.join(CATALOG, "tool-content-seed.json");

const read = (f) => JSON.parse(fs.readFileSync(path.join(CATALOG, f), "utf8"));
const SKIP = new Set(["categories.json", "client-manifest.json", "tool-content-seed.json"]);

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ol = (items) => (items.length ? `<ol>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ol>` : "");
const ul = (items) => (items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "");
const p = (s) => (s ? `<p>${esc(s)}</p>` : "");

// ---- merge every tool source by slug (later sources win, like the backend sync) ----
const tools = new Map();
const put = (slug, patch) => tools.set(slug, { ...(tools.get(slug) ?? { slug }), ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined && v !== null)) });
for (const f of fs.readdirSync(CATALOG).filter((x) => x.endsWith(".json") && !SKIP.has(x)).sort()) {
  const data = read(f);
  if (!Array.isArray(data)) continue;
  for (const t of data) {
    if (!t.slug) continue;
    let definition = t.definition;
    if (!definition && (t.files !== undefined || t.options || t.output)) {
      definition = { files: t.files ?? null, options: t.options ?? [], output: t.output, requires: t.requires, extraFile: t.extraFile, howTo: t.howTo, faq: t.faq };
    }
    put(t.slug, { name: t.name, shortDescription: t.shortDescription, limitations: t.limitations, strategy: t.strategy, definition, archived: t.archived });
  }
}

// client engines: input label / placeholder / examples (EN) so they live in the database too
const engines = { "json-formatter": jsonFormatter, "case-converter": caseConverter, "percentage-calculator": percentageCalculator };
const workspaceOf = (slug) => {
  const e = engines[slug];
  if (!e || (!e.inputLabel && !e.inputPlaceholder && !e.examples?.length)) return null;
  return {
    inputLabelEn: e.inputLabel ?? null, inputLabelKh: null,
    inputPlaceholderEn: e.inputPlaceholder ?? null, inputPlaceholderKh: null,
    examples: (e.examples ?? []).map((x) => ({ label: x.label, labelKh: null, text: x.text, options: x.options ?? null })),
  };
};

const sections = (g, loc) => {
  const kh = loc === "kh";
  return {
    how_to_use: ol(g.steps),
    about: p(g.about),
    good_to_know: ul(g.limits),
    privacy: p(g.privacy),
  };
};

const out = {};
let count = 0;
for (const [slug, t] of [...tools.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  const definition = t.definition ?? {};
  const base = { tool: { name: t.name ?? slug, slug, strategy: t.strategy ?? "SERVER_PYTHON" }, definition, limitations: t.limitations ?? null };
  const en = buildToolGuide({ ...base, locale: "en" });
  const kh = buildToolGuide({ ...base, locale: "kh" });
  const se = sections(en, "en");
  const sk = sections(kh, "kh");
  // EN-only FAQs (tool-specific ones from the definition) come first; align the KH list from the end
  const offset = en.faqs.length - kh.faqs.length;
  const faqs = en.faqs.map((f, i) => {
    const k = offset >= 0 ? kh.faqs[i - offset] : kh.faqs[i];
    return { questionEn: f.q, questionKh: k?.q ?? null, answerHtmlEn: p(f.a), answerHtmlKh: k ? p(k.a) : null, sortOrder: i + 1 };
  });
  const entry = {
    sections: [
      { sectionKey: "how_to_use", sectionType: "STEPS", sortOrder: 1, titleEn: "How to use", titleKh: "របៀបប្រើប្រាស់", bodyHtmlEn: se.how_to_use, bodyHtmlKh: sk.how_to_use },
      { sectionKey: "about", sectionType: "HTML", sortOrder: 2, titleEn: "About this tool", titleKh: "អំពីឧបករណ៍នេះ", bodyHtmlEn: se.about, bodyHtmlKh: sk.about },
      { sectionKey: "good_to_know", sectionType: "HTML", sortOrder: 3, titleEn: "Good to know", titleKh: "ព័ត៌មានគួរដឹង", bodyHtmlEn: se.good_to_know, bodyHtmlKh: sk.good_to_know },
      { sectionKey: "privacy", sectionType: "PRIVACY", sortOrder: 4, titleEn: "Privacy", titleKh: "ឯកជនភាព", bodyHtmlEn: se.privacy, bodyHtmlKh: sk.privacy },
    ].filter((s) => s.bodyHtmlEn),
    faqs,
  };
  const ws = workspaceOf(slug);
  if (ws) entry.workspace = ws;
  out[slug] = entry;
  count++;
}
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`tool-content-seed.json: ${count} tools, ${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB -> ${OUT}`);
