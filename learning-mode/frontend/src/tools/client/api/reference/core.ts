/* API Tools reference data model and the one factory that turns sections of entries into a searchable bilingual Markdown reference. */
import { reportWord } from "@/i18n/report-words";

const terms: Record<string, string> = {
  "URI templates": "គំរូ URI",
  "JWT access tokens": "ថូខឹនចូលប្រើ JWT",
  "Pseudo-headers": "បឋមកថានិម្មិត",
  "Datagrams and WebTransport": "Datagrams និង WebTransport",
  "Offset / limit": "ចំណុចចាប់ផ្ដើម / ដែនកំណត់",
  "Cursor (keyset / seek)": "ទស្សន៍ទ្រនិច (keyset / seek)",
  "Sparse fieldsets": "ការជ្រើសតែវាលដែលត្រូវការ",
  "Correlation id": "លេខសម្គាល់សម្រាប់ភ្ជាប់សំណើ",
  "Multi-tenancy": "ការប្រើប្រព័ន្ធរួមដោយអតិថិជនច្រើន",
  "Service mesh": "បណ្ដាញសេវា",
  "Envoy / Istio gateway": "ច្រកចេញចូល Envoy / Istio",
  "Browser API": "API របស់កម្មវិធីរុករក",
};

function khmerTerm(term: string): string {
  if (/^(Cookie|Link|Deprecation|Sunset|Idempotency-Key) header$/.test(term)) return "បឋមកថា " + term.slice(0, -7);
  return terms[term] ?? reportWord(term);
}
import { Opts } from "../../shared/opts";
import { defineTool, isKhmer, out, selectOpt, textOpt, numOpt, type ApiTool, type Pair } from "../core/spec";

export interface RefEntry {
  term: string;
  en: string;
  kh: string;
  example: string;
  /** Resolved https URL ("" when none). */
  link: string;
}

export interface RefSection {
  id: string;
  title: Pair;
  entries: RefEntry[];
}

const MDN = "https://developer.mozilla.org/en-US/docs/";

/** Expands the link shorthand: `rfc9110#section-9.3.1`, `mdn:Web/HTTP/Methods`, `owasp:0xa1-...`, or a full https URL. */
export function resolveLink(s: string): string {
  const v = s.trim();
  if (!v) return "";
  const rfc = /^rfc(\d{3,5})(#[\w.-]+)?$/i.exec(v);
  if (rfc) return `https://www.rfc-editor.org/rfc/rfc${rfc[1]}${rfc[2] ?? ""}`;
  if (v.startsWith("mdn:")) return MDN + v.slice(4);
  if (v.startsWith("owasp:")) return `https://owasp.org/API-Security/editions/2023/en/${v.slice(6)}/`;
  return v;
}

/** Parses lines of `term|English|Khmer|example|link` (example and link optional); blank lines are ignored. */
export function table(lines: string): RefEntry[] {
  return lines
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [term, en, kh = "", example = "", link = ""] = l.split("|");
      return { term: term.trim(), en: en.trim(), kh: kh.trim(), example: example.trim(), link: resolveLink(link) };
    });
}

export const sec = (id: string, en: string, kh: string, entries: RefEntry[]): RefSection => ({ id, title: [en, kh], entries });

export interface RefMeta {
  nameKh: string;
  desc: Pair;
  use: Pair;
  sections: RefSection[];
  /** Advanced sample: search text and optional section. */
  sample: { query: string; section?: string };
  related?: readonly string[];
  link?: { label: Pair; url: string };
  limits?: Pair;
}

const LIMITS_DEFAULT: Pair = [
  "A reference built into the page: it works offline and sends nothing anywhere. Facts follow the cited standards as of the last review; check the linked standard before relying on a detail for a security-critical or contractual decision.",
  "ឯកសារយោងដែលបង្កប់ក្នុងទំព័រ៖ ដំណើរការដោយគ្មានអ៊ីនធឺណិត ហើយមិនផ្ញើអ្វីទៅកន្លែងណាទេ។ ការពិតតាមស្តង់ដារដែលបានដកស្រង់ សូមពិនិត្យស្តង់ដារដែលមានតំណភ្ជាប់មុនពឹងផ្អែកលើព័ត៌មានលម្អិតសម្រាប់ការសម្រេចចិត្តផ្នែកសុវត្ថិភាព ឬកិច្ចសន្យា។",
];

export function renderRef(
  m: RefMeta,
  opts: { query: string; section: string; kh: boolean; limit: number },
): { text: string; matches: number; total: number } {
  const terms = opts.query.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (x: RefEntry): boolean => {
    if (!terms.length) return true;
    const hay = `${x.term}\n${x.en}\n${x.kh}\n${x.example}\n${x.link}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };
  const total = m.sections.reduce((n, s) => n + s.entries.length, 0);
  const lines: string[] = [];
  let matches = 0;
  let shown = 0;
  for (const s of m.sections) {
    if (opts.section !== "all" && s.id !== opts.section) continue;
    const found = s.entries.filter(hit);
    matches += found.length;
    if (!found.length || shown >= opts.limit) continue;
    lines.push(`## ${opts.kh ? s.title[1] : s.title[0]}`, "");
    for (const x of found) {
      if (shown >= opts.limit) break;
      shown++;
      lines.push(`### ${opts.kh ? khmerTerm(x.term) : x.term}`, "", opts.kh ? x.kh || x.en : x.en, "");
      if (x.example) lines.push(x.example.includes("`") ? `Example: ${x.example}` : `Example: \`${x.example}\``, "");
      if (x.link) lines.push(`Link: ${x.link}`, "");
    }
  }
  const head = opts.kh
    ? `ត្រូវគ្នា ${matches} ក្នុងចំណោម ${total} ធាតុ (បង្ហាញ ${shown})។`
    : `${matches} of ${total} entries match (showing ${shown}).`;
  const none =
    matches === 0
      ? opts.kh
        ? "មិនមានធាតុត្រូវគ្នាទេ។ សូមសាកល្បងពាក្យស្វែងរកផ្សេង ឬលុបតម្រងផ្នែក។"
        : "No entries match. Try another search word or clear the section filter."
      : "";
  return {
    text:
      [`# ${head}`, "", none, ...lines]
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trimEnd() + "\n",
    matches,
    total,
  };
}

/** Builds one reference tool. `title` is the English tool name used for the document heading. */
export function referenceTool(title: string, m: RefMeta): ApiTool {
  const ids = m.sections.map((s) => s.id);
  return defineTool({
    nameKh: m.nameKh,
    desc: m.desc,
    use: m.use,
    kind: "reference",
    options: [
      textOpt("query", "", [
        "Filter entries by one or more words (all must match the term, either language, the example or the link).",
        "ត្រងធាតុតាមពាក្យមួយ ឬច្រើន (ត្រូវតែត្រូវគ្នាទាំងអស់ក្នុងពាក្យ ភាសាទាំងពីរ ឧទាហរណ៍ ឬតំណ)។",
      ]),
      selectOpt("section", ["all", ...ids], "all", [`Show one section only: ${ids.join(", ")}.`, `បង្ហាញតែផ្នែកមួយ៖ ${ids.join(", ")}។`]),
      selectOpt("locale", ["auto", "en", "kh"], "auto", [
        "Language of the document: auto follows the page language.",
        "ភាសានៃឯកសារ៖ auto តាមភាសាទំព័រ។",
      ]),
      numOpt("limit", 500, 1, 2000, ["Maximum number of entries shown.", "ចំនួនធាតុអតិបរមាដែលបង្ហាញ។"]),
    ],
    samples: [{ options: {} }, { options: { query: m.sample.query, section: m.sample.section ?? "all", locale: "kh", limit: 50 } }],
    limits: m.limits ?? LIMITS_DEFAULT,
    related: m.related,
    links: m.link ? [m.link] : undefined,
    ui: { outputLanguage: "markdown" },
    run: ({ options }) => {
      const o = new Opts(options);
      const choice = o.choice("locale", ["auto", "en", "kh"] as const, "auto");
      const kh = choice === "kh" || (choice === "auto" && isKhmer());
      const section = o.choice("section", ["all", ...ids] as const, "all");
      const r = renderRef(m, { query: (o.str("query", "") ?? "").trim().slice(0, 200), section, kh, limit: o.int("limit", 500, 1, 2000) });
      const text = r.text.replace(/^# /, `# ${title}: `);
      return out(text, `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`, "text/markdown", {
        entries: r.total,
        matches: r.matches,
        locale: kh ? "kh" : "en",
      });
    },
  });
}
