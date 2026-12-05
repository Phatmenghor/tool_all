/* The 60 Image Tools, grouped the way people think about them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/image-tools.json); this file only classifies slugs. */

export type ImageGroup = "convert" | "compress" | "geometry" | "filters" | "privacy" | "compose";

export const IMAGE_GROUPS: Record<ImageGroup, readonly string[]> = {
  convert: [
    "jpg-to-png", "png-to-jpg", "webp-to-png", "png-to-webp", "webp-to-jpg", "jpg-to-webp", "bmp-to-png", "bmp-to-jpg",
    "tiff-to-png", "tiff-to-jpg", "gif-to-png", "gif-to-jpg", "heic-to-jpg", "heic-to-png", "svg-to-png", "svg-to-jpg",
    "ico-converter", "ico-to-png", "image-to-base64", "base64-to-image",
  ],
  compress: ["compress-image", "compress-jpg", "compress-png", "compress-webp", "optimize-image-for-web"],
  geometry: [
    "resize-image", "bulk-resize-images", "crop-image", "aspect-ratio-cropper", "rotate-image", "flip-image",
    "auto-orient-image", "straighten-image", "add-image-border", "pad-image-to-square", "trim-image-whitespace",
  ],
  filters: [
    "grayscale-image", "black-and-white-image", "invert-image-colors", "sepia-filter", "blur-image", "sharpen-image",
    "adjust-brightness-contrast", "adjust-saturation-hue", "gamma-correction", "pixelate-image", "vignette-filter", "duotone-filter",
  ],
  privacy: ["watermark-image", "add-text-to-image", "blur-image-region", "strip-image-metadata", "image-metadata-viewer"],
  compose: ["merge-images", "image-collage-maker", "split-image-grid", "round-image-corners", "change-image-dpi", "favicon-generator", "color-palette-extractor"],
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
