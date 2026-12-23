/* The 20 GIF & Animation Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/gif-animation-tools.json); this file only classifies slugs. */

export type GifGroup = "create" | "edit" | "extract";

export const GIF_GROUPS: Record<GifGroup, readonly string[]> = {
  create: [
    "gif-maker-from-images",
    "animated-webp-maker",
    "sprite-sheet-to-gif",
    "animated-loading-spinner-generator",
    "animated-text-banner-gif-maker",
  ],
  edit: [
    "gif-optimizer-compressor",
    "gif-resizer-cropper",
    "gif-speed-fps-changer",
    "gif-reverse-boomerang-maker",
    "gif-rotate-flip-editor",
    "gif-loop-delay-editor",
    "gif-text-watermark-overlay",
    "gif-color-palette-reducer",
    "gif-background-remover",
    "gif-crop-circle-rounded",
    "gif-border-frame-adder",
    "apng-to-gif-converter",
  ],
  extract: ["gif-frame-extractor", "gif-to-sprite-sheet", "gif-metadata-frame-inspector"],
};

const GROUP_BY_SLUG = new Map<string, GifGroup>(
  (Object.entries(GIF_GROUPS) as [GifGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const GIF_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function gifGroupOf(slug: string): GifGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "gif-maker-from-images" -> "gifMakerFromImages": the key stem used for per-tool extra guide copy (guide.gif.x.<stem>). */
export function gifExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
