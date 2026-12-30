/* JWT learning and reference tools (28): offline, searchable, bilingual; no input is processed or stored. */
import { Opts } from "../../shared/opts";
import type { ReportData } from "../../shared/report";
import { isKhmer } from "../core/errors";
import { select, text, type JwtTool } from "../core/spec";
import { coreTopics } from "./data-core";
import { joseTopics } from "./data-jose";
import { lifecycleTopics } from "./data-lifecycle";
import { oauthTopics } from "./data-oauth";
import type { RefEntry, RefTopic } from "./types";

export const REFERENCE_TOPICS: Record<string, RefTopic> = { ...coreTopics, ...joseTopics, ...oauthTopics, ...lifecycleTopics };

const REMINDER =
  "Reading or decoding a token is not verifying it: verify the signature with the right key and validate the claims before trusting anything.";

/** Case-insensitive match over term, both languages, example and reference. */
export function matchEntries(entries: readonly RefEntry[], query: string): RefEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter((e) => e.some((part) => part.toLowerCase().includes(q)));
}

function build(slug: string, topic: RefTopic, o: Opts): ReportData {
  const query = (o.str("query", "", false, null, 200) ?? "").trim();
  const language = o.choice("language", ["auto", "en", "kh", "both"] as const, "auto");
  const lang = language === "auto" ? (isKhmer() ? "kh" : "en") : language;
  const hits = matchEntries(topic.entries, query);
  return {
    topic: slug,
    language: lang,
    query,
    totalEntries: topic.entries.length,
    matchCount: hits.length,
    reminder: REMINDER,
    matches: hits.map(([term, en, kh, example, ref]) => ({
      term,
      ...(lang !== "kh" ? { en } : {}),
      ...(lang !== "en" ? { kh } : {}),
      example,
      reference: ref,
    })),
  };
}

const firstWord = (t: RefTopic) => t.entries[0][0].split(/[\s/]+/)[0].toLowerCase();

const make = (slug: string, t: RefTopic): JwtTool => ({
  nameKh: t.nameKh,
  family: "reference",
  overview: t.overview,
  purpose: t.purpose,
  whenToUse: t.whenToUse,
  useCase: t.useCase,
  related: t.related,
  options: [
    text("query", "", {
      label: ["Search", "ស្វែងរក"],
      help: [
        "Filter the entries by text in English or Khmer. Leave empty to list everything.",
        "ត្រងធាតុតាមអត្ថបទជាអង់គ្លេស ឬខ្មែរ។ ទុកទទេដើម្បីបង្ហាញទាំងអស់។",
      ],
    }),
    select("language", ["auto", "en", "kh", "both"], "auto", {
      label: ["Result language", "ភាសាលទ្ធផល"],
      help: ["Show English, Khmer or both texts; auto follows the page language.", "បង្ហាញអត្ថបទអង់គ្លេស ខ្មែរ ឬទាំងពីរ auto តាមភាសាទំព័រ។"],
    }),
  ],
  run: ({ options }) => build(slug, t, new Opts(options)),
  samples: [{ query: firstWord(t), language: "en" }, { language: "both" }],
  limits: [
    "Offline reference written for this tool. It summarises the standards: the RFC text is the authority.",
    "ឯកសារយោងគ្មានអ៊ីនធឺណិតដែលសរសេរសម្រាប់ឧបករណ៍នេះ។ វាសង្ខេបស្តង់ដារ៖ អត្ថបទ RFC ជាអាជ្ញាធរ។",
  ],
});

export const referenceTools: Record<string, JwtTool> = Object.fromEntries(
  Object.entries(REFERENCE_TOPICS).map(([slug, t]) => [slug, make(slug, t)]),
);
