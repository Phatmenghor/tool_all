/* Reference page model and renderer (agent D). A page is data: summary, key points, a worked example, optional comparison table, official docs. */
import { LINKS } from "./links";
import { bo, out, se, tool, type GitTool, type Pair } from "./c-kit";
import { rel } from "./d-kit";

export type P = Pair;
export interface Page {
  slug: string;
  kh: string;
  name: P;
  sum: P;
  pts: [string, string][];
  ex: string;
  exNote: P;
  tbl?: { head: [P, P, P]; rows: [P, P, P][] };
  refs: string[];
  related?: string[];
}
export const CHECKED: P = [
  "Checked against Git 2.50 (December 2026). Behaviour of older versions can differ; run `git --version` to see yours.",
  "ពិនិត្យជាមួយ Git 2.50 (ធ្នូ 2026)។ ជំនាន់ចាស់ៗអាចខុសគ្នា ប្រើ `git --version` ដើម្បីមើលជំនាន់របស់អ្នក។",
];
export const t = (en: string, kh: string): P => [en, kh] as unknown as P;
export const REFERENCE_SLUGS: string[] = [];

const sec = (lang: string, p: P, f: (s: string) => string[]): string[] =>
  lang === "en" ? f(p[0]) : lang === "kh" ? f(p[1]) : [...f(p[0]), "", ...f(p[1])];

export function renderPage(pg: Page, lang: "en" | "kh" | "both", example: boolean): string {
  const L: string[] = [];
  const both = lang === "both";
  const pick = (p: P) => (lang === "kh" ? p[1] : p[0]);
  L.push(
    both ? `${pg.name[0]} / ${pg.name[1]}` : pick(pg.name),
    "=".repeat(Math.min(60, (both ? pg.name[0].length + pg.name[1].length + 3 : pick(pg.name).length) || 3)),
    "",
  );
  L.push(...sec(lang, pg.sum, (s) => [s]), "");
  L.push(lang === "kh" ? "ចំណុចសំខាន់" : both ? "Key points / ចំណុចសំខាន់" : "Key points");
  for (const [en, kh] of pg.pts) L.push(both ? `- ${en}\n  ${kh}` : `- ${lang === "kh" ? kh : en}`);
  if (pg.tbl) {
    const h = pg.tbl.head;
    const c = (p: P) => (both ? `${p[0]} / ${p[1]}` : pick(p));
    L.push(
      "",
      lang === "kh" ? "ការប្រៀបធៀប" : both ? "Comparison / ការប្រៀបធៀប" : "Comparison",
      "",
      `| ${c(h[0])} | ${c(h[1])} | ${c(h[2])} |`,
      "|---|---|---|",
      ...pg.tbl.rows.map((r) => `| ${c(r[0])} | ${c(r[1])} | ${c(r[2])} |`),
    );
  }
  if (example)
    L.push(
      "",
      lang === "kh" ? "ឧទាហរណ៍ដែលអាចដំណើរការបាន" : both ? "Worked example / ឧទាហរណ៍ដែលអាចដំណើរការបាន" : "Worked example",
      "",
      ...pg.ex.split("\n").map((x) => `    ${x}`),
      "",
      ...sec(lang, pg.exNote, (s) => [s]),
    );
  L.push("", lang === "kh" ? "ឯកសារផ្លូវការ" : both ? "Official documentation / ឯកសារផ្លូវការ" : "Official documentation");
  for (const k of pg.refs) {
    const l = LINKS[k];
    if (l) L.push(`- ${both ? `${l.label[0]} / ${l.label[1]}` : pick(l.label)}: ${l.url}`);
  }
  L.push("", ...sec(lang, CHECKED, (s) => [s]));
  return L.join("\n");
}

export function pageTool(pg: Page, all: readonly string[]): GitTool {
  const related = pg.related ?? rel(pg.slug, all, 4);
  return tool({
    kh: pg.kh,
    kind: "ref",
    subj: [`the "${pg.name[0]}" reference page`, `ទំព័រយោង "${pg.name[1]}"`],
    extra: [
      `A short, checked reference in English and Khmer with a runnable example${pg.tbl ? " and a comparison table" : ""}. It explains concepts; it does not run Git or read your repository.`,
      `ឯកសារយោងខ្លីដែលបានពិនិត្យជាភាសាអង់គ្លេស និងខ្មែរ ជាមួយឧទាហរណ៍ដែលអាចដំណើរការបាន${pg.tbl ? " និងតារាងប្រៀបធៀប" : ""}។ វាពន្យល់គោលគំនិត មិនរត់ Git ឬអាន repository របស់អ្នកទេ។`,
    ],
    options: [
      se("lang", ["both", "en", "kh"], "both", "Language of the page.", "ភាសានៃទំព័រ។"),
      bo("example", true, "Include the worked example.", "រួមបញ្ចូលឧទាហរណ៍។"),
    ],
    samples: [{}, { lang: "kh", example: false }],
    related,
    refs: pg.refs,
    run: (o) =>
      out(
        renderPage(pg, o.choice("lang", ["both", "en", "kh"] as const, "both"), o.bool("example", true)),
        `${pg.slug}.md`,
        {},
        "text/markdown",
      ),
  });
}
