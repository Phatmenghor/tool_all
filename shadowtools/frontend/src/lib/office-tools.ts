/* The 34 Document & Office Tools, grouped the way people think about office files. Used for icons/colours (tool-visual) and for the friendly guide
 * copy (tool-guide). The category itself lives in the backend (category/document-office-tools.json); this file only classifies slugs. */

export type OfficeGroup = "word" | "convert" | "excel" | "ppt" | "text" | "privacy";

export const OFFICE_GROUPS: Record<OfficeGroup, readonly string[]> = {
  /* Word documents: to and from text, Markdown and HTML, merge, pictures */
  word: [
    "word-to-txt",
    "word-to-html",
    "word-to-markdown",
    "txt-to-word",
    "markdown-to-word",
    "html-to-word",
    "merge-word-documents",
    "extract-images-from-word",
  ],
  /* OpenDocument and RTF conversions: RTF, ODT, ODS, ODP and slides to pictures */
  convert: [
    "word-to-rtf",
    "word-to-odt",
    "odt-to-word",
    "rtf-to-word",
    "excel-to-ods",
    "ods-to-excel",
    "powerpoint-to-odp",
    "odp-to-powerpoint",
    "powerpoint-to-images",
  ],
  /* Excel: merge, split, clean, deduplicate, formulas, HTML / Markdown tables, inspect */
  excel: [
    "merge-excel-workbooks",
    "split-excel-sheets",
    "excel-to-html",
    "excel-to-markdown",
    "clean-excel-whitespace",
    "remove-duplicate-excel-rows",
    "excel-formula-to-values",
    "excel-sheet-inspector",
  ],
  /* PowerPoint: text, pictures, merge, inspect */
  ppt: [
    "powerpoint-to-txt",
    "images-to-powerpoint",
    "extract-images-from-powerpoint",
    "merge-powerpoint-presentations",
    "powerpoint-inspector",
  ],
  /* Reading text and facts out of files */
  text: ["rtf-to-txt", "odt-to-txt", "word-inspector"],
  privacy: ["remove-office-metadata"],
};

const GROUP_BY_SLUG = new Map<string, OfficeGroup>(
  (Object.entries(OFFICE_GROUPS) as [OfficeGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const OFFICE_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function officeGroupOf(slug: string): OfficeGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "word-to-txt" -> "wordToTxt": the key stem used for per-tool extra guide copy (guide.office.x.<stem>). */
export function officeExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
