/* Group 13: Offline searchable bilingual SQL reference tool builders (28 tools). */
import type { SqlTool } from "../core/spec";
import { Opts } from "../../shared/opts";
import { SQL_REFERENCE_ENTRIES, type SqlRefEntry } from "./data";

const khHeadings: Record<string, string> = {
  "Interval arithmetic": "ការគណនាចន្លោះពេល",
  "Frame clause (ROWS BETWEEN)": "ឃ្លាកំណត់ស៊ុម (ROWS BETWEEN)",
  "B-Tree Index": "លិបិក្រម B-Tree",
  "Composite Index Leftmost Prefix": "បុព្វបទខាងឆ្វេងបំផុតនៃលិបិក្រមផ្សំ",
  "Partial / Filtered Index": "លិបិក្រមមួយផ្នែក ឬមានតម្រង",
  "Transactional DDL": "DDL ក្នុងប្រតិបត្តិការ",
  "BEFORE / AFTER Trigger": "ទ្រីហ្គ័រ BEFORE / AFTER",
  "NEW / OLD Row References": "ការយោងជួរដេក NEW / OLD",
  "Non-Recursive CTE": "CTE ដែលមិនយោងខ្លួនឯង",
  "Sargable Predicates": "លក្ខខណ្ឌស្វែងរកដែលអាចប្រើលិបិក្រម",
  "Covering Index (Index-Only Scan)": "លិបិក្រមគ្របដណ្ដប់ (ស្កេនតែលិបិក្រម)",
  "Keyset Pagination": "ការបែងចែកទំព័រតាមសំណុំសោ",
  "ON CONFLICT Upsert": "ការបញ្ចូល ឬធ្វើបច្ចុប្បន្នភាពដោយប្រើ ON CONFLICT",
  "Oracle 23ai Enhancements": "ការកែលម្អក្នុង Oracle 23ai",
  "Parameterized Queries Only": "ប្រើតែសំណួរដែលមានប៉ារ៉ាម៉ែត្រ",
  "Least-Privilege Roles": "តួនាទីដែលមានតែសិទ្ធិចាំបាច់",
  "Destructive Guardrails": "វិធានការការពារពេលអនុវត្តប្រតិបត្តិការដែលអាចបំផ្លាញទិន្នន័យ",
  "Logical vs Physical Backups": "ការបម្រុងទុកបែបតក្ក និងបែបរូបវន្ត",
  "Connection Pooling": "ការប្រើក្រុមការតភ្ជាប់ឡើងវិញ",
};

function activeLocale(): "en" | "kh" {
  if (typeof document !== "undefined") {
    const lang = document.documentElement.lang.toLowerCase();
    if (lang.startsWith("km") || lang.startsWith("kh")) return "kh";
  }
  return "en";
}

function makeReferenceTool(entries: readonly SqlRefEntry[]): SqlTool {
  return {
    options: [
      { name: "search", type: "text", default: "" },
      { name: "locale", type: "select", default: "auto", options: [{ value: "auto" }, { value: "en" }, { value: "kh" }] },
    ],
    run: ({ options }) => {
      const opts = new Opts(options);
      const query = (opts.str("search", "") ?? "").trim().toLowerCase();
      const locOpt = opts.choice("locale", ["auto", "en", "kh"] as const, "auto");
      const lang = locOpt === "auto" ? activeLocale() : locOpt;
      // English pages keep canonical terms even when the example requests a Khmer description.
      const khLabels = lang === "kh" && activeLocale() === "kh";
      const matches = entries
        .filter(([term, en, kh, example, compat]) => {
          if (!query) return true;
          return (
            (khLabels && khHeadings[term]?.toLowerCase().includes(query)) ||
            term.toLowerCase().includes(query) ||
            en.toLowerCase().includes(query) ||
            kh.toLowerCase().includes(query) ||
            example.toLowerCase().includes(query) ||
            compat.toLowerCase().includes(query)
          );
        })
        .map(([term, en, kh, example, compatibility]) => ({
          term: khLabels ? (khHeadings[term] ?? term) : term,
          description: lang === "kh" ? kh : en,
          example:
            lang === "kh" && example === "Decompose overlapping candidate keys cleanly."
              ? "បំបែកតារាងឱ្យបានត្រឹមត្រូវ នៅពេលសោបេក្ខភាពមានជួរឈររួមគ្នា។"
              : example,
          compatibility,
        }));
      return {
        locale: lang,
        totalEntries: entries.length,
        matchCount: matches.length,
        matches,
      };
    },
  };
}

export const referenceTools: Record<string, SqlTool> = Object.fromEntries(
  Object.entries(SQL_REFERENCE_ENTRIES).map(([slug, entries]) => [slug, makeReferenceTool(entries)]),
);

export { SQL_REFERENCE_ENTRIES };
