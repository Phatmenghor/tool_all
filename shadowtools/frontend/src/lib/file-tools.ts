/* The 28 File & Archive Tools, grouped the way people think about files. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/file-archive-tools.json); this file only classifies slugs. */

export type FileGroup = "archives" | "tabular" | "inspect" | "utilities";

export const FILE_GROUPS: Record<FileGroup, readonly string[]> = {
  archives: [
    "create-zip-archive",
    "extract-zip-archive",
    "zip-inspector",
    "create-tar-gz-archive",
    "extract-tar-gz-archive",
    "gzip-compress-file",
    "gzip-decompress-file",
    "zip-to-tar-gz",
    "tar-gz-to-zip",
  ],
  tabular: ["csv-to-excel", "excel-to-csv", "excel-to-json", "json-file-to-excel", "csv-delimiter-converter", "merge-csv-files"],
  inspect: [
    "file-hash-generator",
    "file-checksum-verifier",
    "file-type-detector",
    "file-size-analyzer",
    "compare-two-files",
    "hex-file-viewer",
  ],
  utilities: [
    "split-file-into-chunks",
    "merge-file-chunks",
    "file-to-base64",
    "base64-file-decoder",
    "line-ending-converter",
    "file-encoding-converter",
    "sqlite-db-inspector",
  ],
};

const GROUP_BY_SLUG = new Map<string, FileGroup>(
  (Object.entries(FILE_GROUPS) as [FileGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const FILE_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function fileGroupOf(slug: string): FileGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "zip-inspector" -> "zipInspector": the key stem used for per-tool extra guide copy (guide.file.x.<stem>). */
export function fileExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
