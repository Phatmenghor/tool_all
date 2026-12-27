/* Shared shape and renderer of the bilingual Docker reference pages. */
import { LINKS } from "./links";
import { inputD, invalid, isKh, pick, tool, type Pair } from "./c-kit";
import { out, type DockerTool } from "./spec";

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
  /** Comparison table (pages whose name contains "vs") or a reference table. */
  table?: { title: Pair; head: Cell[]; rows: Cell[][] };
  /** Keys of `LINKS`. */
  refs: string[];
  /** Further official documentation pages: [label, url]. */
  urls?: [string, string][];
  related: string[];
  /** A word that appears in the first section, used for the second sample. */
  kw: string;
  /** Re-computes the claims of the worked example in code (run by the tests). */
  check?: () => boolean;
}

/** Version statement every page carries. */
export const WRITTEN_AGAINST: Pair = [
  "Written against Docker Engine 28, Docker Compose v2 (Compose Specification) and Dockerfile syntax 1.x.",
  "សរសេរដោយផ្អែកលើ Docker Engine 28, Docker Compose v2 (Compose Specification) និង Dockerfile syntax 1.x។",
];

const cell = (c: Cell): string => (typeof c === "string" ? c : pick(c)).replace(/\|/g, "\\|");
export const sec = (hEn: string, hKh: string, bEn: string, bKh: string): Sec => ({ h: [hEn, hKh], b: [bEn, bKh] });
/** Table cell shorthand with the same text in both languages. */
export const same = (s: string): Pair => [s, s];

const hay = (s: Sec) => `${s.h[0]}\n${s.b[0]}\n${s.h[1]}\n${s.b[1]}`.toLowerCase();

export function renderRef(title: string, d: RefDef, filter: string): string {
  const f = filter.trim().toLowerCase();
  if (f.length > 100) invalid("filter is longer than 100 characters");
  const secs = f ? d.secs.filter((s) => hay(s).includes(f)) : d.secs;
  const parts = [`# ${title}`, "", pick(d.ov), "", `_${pick(WRITTEN_AGAINST)}_`, ""];
  for (const s of secs) parts.push(`## ${pick(s.h)}`, "", pick(s.b), "");
  if (!f) {
    parts.push(`## ${isKh() ? "ឧទាហរណ៍" : "Worked example"}`, "", "```", d.ex.code, "```", "", pick(d.ex.note), "");
    if (d.table) {
      parts.push(
        `## ${pick(d.table.title)}`,
        "",
        `| ${d.table.head.map(cell).join(" | ")} |`,
        `| ${d.table.head.map(() => "---").join(" | ")} |`,
      );
      for (const r of d.table.rows) parts.push(`| ${r.map(cell).join(" | ")} |`);
      parts.push("");
    }
  }
  parts.push(`## ${isKh() ? "ឯកសារយោង" : "References"}`, "");
  for (const k of d.refs) {
    const l = LINKS[k];
    if (l) parts.push(`- ${pick(l.label)}: ${l.url}`);
  }
  for (const [label, url] of d.urls ?? []) parts.push(`- ${label}: ${url}`);
  return parts.join("\n");
}

export function refTool(d: RefDef): DockerTool {
  return tool({
    kh: d.kh,
    ov: d.ov,
    use: d.use,
    limit: [`${d.limit[0]} ${WRITTEN_AGAINST[0]}`, `${d.limit[1]} ${WRITTEN_AGAINST[1]}`],
    input: true,
    options: [
      inputD(
        "Optional word to show only the sections that contain it. Leave empty for the whole page.",
        "ពាក្យស្រេចចិត្តដើម្បីបង្ហាញតែផ្នែកដែលមានវា។ ទុកទទេដើម្បីបង្ហាញទាំងទំព័រ។",
        false,
      ),
    ],
    samples: [{}, { input: d.kw }],
    related: d.related,
    refs: d.refs,
    run: (_o, text) => {
      const f = text.trim();
      if (f.length > 100) invalid("filter is longer than 100 characters");
      if (f && !d.secs.some((s) => hay(s).includes(f.toLowerCase()))) invalid(`no section matches "${f.slice(0, 40)}"`);
      return out(renderRef(pick([d.en, d.kh]), d, text), "reference.md", { sections: d.secs.length }, "text/markdown");
    },
  });
}
