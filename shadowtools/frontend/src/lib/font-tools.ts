/* The 22 Font & Typography Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/font-typography-tools.json); this file only classifies slugs. */

export type FontGroup = "preview" | "css" | "files" | "math";

export const FONT_GROUPS: Record<FontGroup, readonly string[]> = {
  /* Preview, testing and pairing */
  preview: [
    "font-pairing-recommender",
    "font-specimen-waterfall-generator",
    "font-glyph-sheet-generator",
    "typography-scale-generator",
    "fluid-typography-clamp-calculator",
    "line-height-measure-calculator",
    "variable-font-css-previewer",
  ],
  /* CSS and web font generators */
  css: [
    "css-font-face-rule-generator",
    "system-font-stack-generator",
    "google-fonts-import-snippet-generator",
    "css-text-shadow-stroke-generator",
    "css-gradient-text-effects-generator",
    "opentype-feature-settings-builder",
    "font-unicode-range-generator",
  ],
  /* Font file inspection and conversion (one uploaded .ttf, .otf or .woff) */
  files: [
    "font-metadata-license-inspector",
    "font-metrics-baseline-analyzer",
    "font-glyph-unicode-coverage-checker",
    "font-file-converter",
    "font-subsetter",
    "font-base64-data-uri-encoder",
  ],
  /* Readability and type maths */
  math: ["font-size-contrast-readability-checker", "kerning-tracking-letter-spacing-calculator"],
};

const GROUP_BY_SLUG = new Map<string, FontGroup>(
  (Object.entries(FONT_GROUPS) as [FontGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const FONT_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function fontGroupOf(slug: string): FontGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "font-pairing-recommender" -> "fontPairingRecommender": the key stem used for per-tool extra guide copy (guide.font.x.<stem>). */
export function fontExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
