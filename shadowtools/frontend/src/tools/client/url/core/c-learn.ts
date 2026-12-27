/* Shared shape and renderer of the bilingual reference tools. */
import { LINKS } from "./links";
import { inputD, invalid, isKh, pick, tool } from "./c-kit";
import { out, type Pair, type UrlTool } from "./spec";

export type Cell = string | Pair;
export interface Sec {
  h: Pair;
  b: Pair;
}
export interface RefDef {
  en: string;
  kh: string;
  ov: Pair;
  use: Pair;
  limit: Pair;
  secs: Sec[];
  /** Worked example: a short input and what it shows. */
  ex: { code: string; note: Pair };
  /** Comparison table (tools whose name contains "vs") or a reference table. */
  table?: { title: Pair; head: Cell[]; rows: Cell[][] };
  refs: string[];
  related: string[];
  /** A word that appears in the first section, used for the second sample. */
  kw: string;
  /** Re-computes the claims of the worked example in code (run by the tests). */
  check?: () => boolean;
}

const cell = (c: Cell): string => (typeof c === "string" ? c : pick(c)).replace(/\|/g, "\\|");
export const sec = (hEn: string, hKh: string, bEn: string, bKh: string): Sec => ({ h: [hEn, hKh], b: [bEn, bKh] });

const hay = (s: Sec) => `${s.h[0]}\n${s.b[0]}\n${s.h[1]}\n${s.b[1]}`.toLowerCase();

export function renderRef(title: string, d: RefDef, filter: string): { text: string; sections: number } {
  const f = filter.trim().toLowerCase();
  if (f.length > 100) invalid("filter is longer than 100 characters");
  const secs = f ? d.secs.filter((s) => hay(s).includes(f)) : d.secs;
  // A filtered view keeps the table rows that match, so a section that says "see the table" still has them.
  const rows = d.table ? (f ? d.table.rows.filter((r) => r.join("\n").toLowerCase().includes(f)) : d.table.rows) : [];
  if (!secs.length) invalid(`no section matches "${filter.trim().slice(0, 40)}"`);
  const parts = [`# ${title}`, "", pick(d.ov), ""];
  for (const s of secs) parts.push(`## ${pick(s.h)}`, "", pick(s.b), "");
  if (!f) {
    parts.push(`## ${isKh() ? "ឧទាហរណ៍" : "Worked example"}`, "", "```", d.ex.code, "```", "", pick(d.ex.note), "");
  }
  if (d.table && rows.length) {
    parts.push(
      `${f ? "###" : "##"} ${pick(d.table.title)}`,
      "",
      `| ${d.table.head.map(cell).join(" | ")} |`,
      `| ${d.table.head.map(() => "---").join(" | ")} |`,
    );
    for (const r of rows) parts.push(`| ${r.map(cell).join(" | ")} |`);
    parts.push("");
  }
  parts.push(`## ${isKh() ? "ឯកសារយោង" : "References"}`, "");
  for (const k of d.refs) {
    const l = LINKS[k];
    if (l) parts.push(`- ${pick(l.label)}: ${l.url}`);
  }
  return { text: parts.join("\n"), sections: secs.length };
}

export function refTool(d: RefDef): UrlTool {
  return tool({
    kh: d.kh,
    ov: d.ov,
    use: d.use,
    limit: d.limit,
    input: true,
    options: [
      inputD(
        [
          "Optional word to show only the sections that contain it. Leave empty for the whole page.",
          "ពាក្យស្រេចចិត្តដើម្បីបង្ហាញតែផ្នែកដែលមានវា។ ទុកទទេដើម្បីបង្ហាញទាំងទំព័រ។",
        ],
        false,
      ),
    ],
    samples: [{}, { input: d.kw }],
    related: d.related,
    refs: d.refs,
    run: (_o, text) => {
      const rendered = renderRef(pick([d.en, d.kh]), d, text);
      return out(rendered.text, "reference.md", { sections: rendered.sections }, "text/markdown");
    },
  });
}
