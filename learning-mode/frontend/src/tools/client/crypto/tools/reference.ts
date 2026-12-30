/* Learning and reference tools: one searchable bilingual (English + Khmer) topic per slug. Static content, no secrets involved. */
import { CORE_TOPICS } from "../reference/core";
import { KDF_TOPICS } from "../reference/kdf";
import { PROTOCOL_TOPICS } from "../reference/protocols";
import type { Topic } from "../reference/data";
import { KH_TERMS } from "../reference/kh-terms";
import { sel, text, tool, type CTool } from "../core/spec";

export const REFERENCE_TOPICS: Record<string, Topic> = { ...CORE_TOPICS, ...KDF_TOPICS, ...PROTOCOL_TOPICS };

const isKhmer = () => typeof document !== "undefined" && document.documentElement.lang === "km";

const makeTool = (t: Topic): CTool =>
  tool([sel("section", ["all", ...t.sections.map((s) => s.id)], "all"), text("search", "")], (o) => {
    const section = o.choice("section", ["all", ...t.sections.map((s) => s.id)], "all");
    const q = (o.str("search", "") ?? "").trim().toLowerCase();
    const km = isKhmer();
    const sections = t.sections
      .filter((s) => section === "all" || s.id === section)
      .map((s) => ({
        entries: s.entries
          .filter((e) => !q || `${e.term} ${e.en} ${e.kh} ${e.example}`.toLowerCase().includes(q))
          .map((e) =>
            km
              ? { term: KH_TERMS[e.term] ?? e.term, description: e.kh || e.en, ...(e.example ? { example: e.example } : {}) }
              : { term: e.term, description: e.en, descriptionKh: e.kh, ...(e.example ? { example: e.example } : {}) },
          ),
        title: s.title,
      }))
      .filter((s) => s.entries.length)
      .map((s) => (km ? { section: s.title[1], entries: s.entries } : { section: s.title[0], sectionKh: s.title[1], entries: s.entries }));
    const matches = sections.reduce((n, s) => n + s.entries.length, 0);
    // In Khmer mode only the Khmer text is returned, so the page never shows the English and Khmer summaries side by side.
    return km ? { summary: t.summary[1], matches, sections } : { summary: t.summary[0], summaryKh: t.summary[1], matches, sections };
  });

export const REFERENCE_TOOLS: Record<string, CTool> = Object.fromEntries(
  Object.entries(REFERENCE_TOPICS).map(([slug, t]) => [slug, makeTool(t)]),
);
