/* Registers workspace screens, syntax languages and honesty notices for all 280 UUID & ID Generator tools. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/uuid/groups";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { uuidInputNotice } from "./notices";

/** Tools that accept pasted text in the main editor (matches `input: true` on each IdTool spec). */
export const UUID_EDITOR_SLUGS = new Set<string>([
  "uuid-validator",
  "uuid-version-detector",
  "uuid-variant-detector",
  "uuid-inspector",
  "uuid-parser",
  "uuid-timestamp-extractor",
  "uuid-namespace-inspector",
  "uuid-format-checker",
  "uuid-comparison",
  "uuid-duplicate-finder",
  "uuid-duplicate-remover",
  "uuid-sorter",
  "uuid-statistics-analyzer",
  "uuid-to-uppercase",
  "uuid-to-lowercase",
  "uuid-to-compact-format",
  "compact-uuid-to-standard-format",
  "uuid-to-urn",
  "urn-to-uuid",
  "uuid-to-guid",
  "guid-to-uuid",
  "uuid-to-binary",
  "binary-to-uuid",
  "uuid-to-hexadecimal",
  "hexadecimal-to-uuid",
  "uuid-to-base64",
  "base64-to-uuid",
  "uuid-to-base64url",
  "base64url-to-uuid",
  "uuid-to-base58",
  "base58-to-uuid",
  "uuid-to-base62",
  "base62-to-uuid",
  "uuid-to-integer",
  "integer-to-uuid",
  "uuid-to-byte-array",
  "byte-array-to-uuid",
  "uuid-to-sql-binary",
  "sql-binary-to-uuid",
  "uuid-v1-to-uuid-v6-converter",
  "uuid-byte-order-converter",
  "hashids-encoder-decoder",
  "sqids-encoder-decoder",
  "ulid-validator",
  "ulid-timestamp-extractor",
  "nano-id-validator",
  "snowflake-id-decoder",
  "snowflake-timestamp-extractor",
  "snowflake-worker-id-extractor",
  "snowflake-sequence-extractor",
  "sonyflake-id-decoder",
  "ksuid-validator",
  "ksuid-timestamp-extractor",
  "cuid-validator",
  "cuid2-validator",
  "xid-validator",
  "xid-decoder",
  "typeid-validator",
  "typeid-decoder",
  "tsid-decoder",
  "objectid-validator",
  "objectid-timestamp-extractor",
  "firebase-push-id-decoder",
  "distributed-id-format-detector",
  "distributed-id-comparison",
  "database-id-indexing-analyzer",
  "redis-stream-id-generator",
  "ean-8-generator-validator",
  "ean-13-generator-validator",
  "upc-a-generator-validator",
  "gtin-generator-validator",
  "upc-e-generator-validator",
  "isbn-10-generator-validator",
  "isbn-13-generator-validator",
  "issn-generator-validator",
  "isbn-10-to-isbn-13-converter",
  "sscc-generator-validator",
  "gs1-check-digit-calculator",
  "luhn-check-digit-calculator",
  "luhn-validator",
  "verhoeff-check-digit-calculator",
  "verhoeff-validator",
  "damm-check-digit-calculator",
  "damm-validator",
  "modulo-10-check-digit-calculator",
  "modulo-11-check-digit-calculator",
  "custom-check-digit-generator",
  "bulk-id-validator",
  "bulk-id-converter",
  "bulk-id-formatter",
  "bulk-id-comparison",
  "id-duplicate-finder",
  "id-duplicate-remover",
  "id-list-sorter",
  "id-list-randomizer",
  "id-list-merger",
  "id-list-splitter",
  "id-list-filter",
  "id-prefix-remover",
  "id-suffix-remover",
  "id-pattern-extractor",
  "id-format-detector",
  "id-length-analyzer",
  "id-frequency-analyzer",
  "id-collision-analyzer",
  "id-entropy-calculator",
  "id-list-to-json",
  "id-list-to-csv",
  "id-list-to-excel",
  "id-list-to-sql-insert",
  "id-list-to-text",
]);

const NOTICE_GROUPS = new Set([
  "uuid-generators",
  "distributed-id-generators",
  "random-id-generators",
  "sequential-and-business-id-generators",
  "barcode-and-standard-identifiers",
]);

const OUTPUT_LANGS: Record<string, CodeLanguage> = {
  "uuid-to-sql-binary": "sql",
  "id-list-to-sql-insert": "sql",
  "id-list-to-json": "json",
  "id-list-to-csv": "csv",
  "typescript-uuid-code-generator": "typescript",
  "nextjs-id-generator-code": "typescript",
};

function outputLangOf(slug: string, group: string): CodeLanguage {
  if (OUTPUT_LANGS[slug]) return OUTPUT_LANGS[slug];
  if (group === "database-id-tools")
    return slug.includes("comparison") || slug.includes("calculator") || slug.includes("analyzer") ? "json" : "sql";
  if (group === "programming-and-integration") return "code";
  if (group === "uuid-validation-and-analysis" || group === "distributed-id-validation-and-analysis" || group === "learning-and-references")
    return "json";
  return "text";
}

for (const slug of CLIENT_CATEGORY_SLUGS["uuid-id-generators"]) {
  const group = GROUP_OF[slug] ?? "";
  registerToolScreen(slug, {
    layout: UUID_EDITOR_SLUGS.has(slug) ? "editor-output" : "form-result",
    inputLanguage: "text",
    outputLanguage: outputLangOf(slug, group),
    live: false,
    ...(NOTICE_GROUPS.has(group) ? { panels: { inputNotice: uuidInputNotice } } : {}),
  });
}
