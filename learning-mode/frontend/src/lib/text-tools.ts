/* The 30 Text Tools, grouped the way people think about text work. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/text-tools.json); this file only classifies slugs. */

export type TextGroup = "clean" | "lines" | "extract" | "transform";

export const TEXT_GROUPS: Record<TextGroup, readonly string[]> = {
  clean: [
    "remove-extra-spaces",
    "remove-line-breaks",
    "add-line-breaks",
    "remove-empty-lines",
    "strip-punctuation-symbols",
    "normalize-unicode-text",
    "find-and-replace-text",
    "indent-unindent-text",
  ],
  lines: [
    "reverse-text",
    "shuffle-lines",
    "add-line-numbers",
    "add-prefix-suffix-lines",
    "filter-lines",
    "extract-column-from-text",
    "join-split-text",
    "compare-lists",
  ],
  extract: [
    "extract-emails",
    "extract-urls",
    "extract-phone-numbers",
    "extract-numbers",
    "extract-hashtags-mentions",
    "word-frequency-counter",
    "text-readability-analyzer",
  ],
  transform: [
    "text-repeater",
    "fancy-unicode-text",
    "upside-down-text",
    "morse-code-converter",
    "rot13-caesar-cipher",
    "nato-phonetic-converter",
    "random-text-picker",
  ],
};

const GROUP_BY_SLUG = new Map<string, TextGroup>(
  (Object.entries(TEXT_GROUPS) as [TextGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const TEXT_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function textGroupOf(slug: string): TextGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "word-frequency-counter" -> "wordFrequencyCounter": the key stem used for per-tool extra guide copy (guide.text.x.<stem>). */
export function textExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
