/* Group 13: Offline searchable bilingual SQL reference tool builders (28 tools). */
import type { SqlTool } from "../core/spec";
import { Opts } from "../../shared/opts";
import { SQL_REFERENCE_ENTRIES, type SqlRefEntry } from "./data";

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
      const matches = entries
        .filter(([term, en, kh, example, compat]) => {
          if (!query) return true;
          return (
            term.toLowerCase().includes(query) ||
            en.toLowerCase().includes(query) ||
            kh.toLowerCase().includes(query) ||
            example.toLowerCase().includes(query) ||
            compat.toLowerCase().includes(query)
          );
        })
        .map(([term, en, kh, example, compatibility]) => ({
          term,
          description: lang === "kh" ? kh : en,
          example: lang === "kh" && example === "Decompose overlapping candidate keys cleanly."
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
