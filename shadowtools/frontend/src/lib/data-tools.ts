/* The 24 Data & CSV Tools, grouped the way people think about tables. Used for icons/colours (tool-visual) and for the friendly guide copy
 * (tool-guide). The category itself lives in the backend (category/data-csv-tools.json); this file only classifies slugs. */

export type DataGroup = "clean" | "reshape" | "analyze" | "convert" | "mock";

export const DATA_GROUPS: Record<DataGroup, readonly string[]> = {
  /* Cleaning and preparation */
  clean: [
    "clean-csv-data",
    "deduplicate-csv-rows",
    "fill-missing-csv-values",
    "filter-csv-rows",
    "sort-csv-rows",
    "select-reorder-csv-columns",
    "split-csv-file",
  ],
  /* Reshaping, joins and aggregation */
  reshape: ["transpose-csv", "pivot-csv-table", "unpivot-csv-table", "join-csv-files", "group-aggregate-csv"],
  /* Profiling, validation, comparison and privacy */
  analyze: ["csv-profiler-summary", "validate-csv-structure", "compare-csv-files", "anonymize-csv-columns"],
  /* SQL, Markdown, HTML and NDJSON / JSON */
  convert: [
    "csv-to-sql-inserts",
    "csv-to-markdown-table",
    "csv-to-html-table",
    "csv-to-ndjson",
    "ndjson-to-csv",
    "json-to-ndjson",
    "ndjson-to-json",
  ],
  /* Made-up test data */
  mock: ["generate-mock-csv-data"],
};

const GROUP_BY_SLUG = new Map<string, DataGroup>(
  (Object.entries(DATA_GROUPS) as [DataGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const DATA_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function dataGroupOf(slug: string): DataGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "clean-csv-data" -> "cleanCsvData": the key stem used for per-tool extra guide copy (guide.data.x.<stem>). */
export function dataExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
