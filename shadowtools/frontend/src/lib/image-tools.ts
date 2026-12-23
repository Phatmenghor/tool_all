/* Curated Image Tools, grouped the way people think about them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/image-tools.json); this file only classifies slugs. */

export type ImageGroup = "convert" | "compress" | "geometry" | "filters" | "privacy" | "compose";

export const IMAGE_GROUPS: Record<ImageGroup, readonly string[]> = {
  convert: [
    "jpg-to-png",
    "png-to-jpg",
    "webp-to-png",
    "png-to-webp",
    "webp-to-jpg",
    "jpg-to-webp",
    "heic-to-jpg",
    "svg-to-png",
    "ico-converter",
  ],
  compress: ["compress-image"],
  geometry: ["resize-image", "crop-image"],
  filters: ["image-editor"],
  privacy: ["watermark-image", "strip-image-metadata"],
  compose: ["image-collage-maker"],
};

const GROUP_BY_SLUG = new Map<string, ImageGroup>(
  (Object.entries(IMAGE_GROUPS) as [ImageGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const IMAGE_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function imageGroupOf(slug: string): ImageGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "svg-to-png" -> "svgToPng": the key stem used for per-tool extra guide copy (guide.img.x.<stem>). */
export function imageExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
