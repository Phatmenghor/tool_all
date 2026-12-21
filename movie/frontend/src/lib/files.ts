/* The ONE place that builds image URLs. Stored images live in Resource Storage and are served through the
 * same-origin /media proxy as /media/<project>/<month>/<id>?size=sm|md|o. The project key never reaches the browser. */
export const IMAGE_SIZES = ["sm", "md", "o"] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];

/** Pixel widths of the stored variants, used for srcset. The original ("o") is capped at the widest. */
export const IMAGE_WIDTHS: Record<ImageSize, number> = {
  sm: 160,
  md: 640,
  o: 1600,
};

export const MEDIA_PATH_PREFIX = "/media/";
export const NO_IMAGE_SRC = "/images/no-image.svg";

/** True for a path served by Resource Storage (as opposed to an external http URL or a local /images asset). */
export const isStoredImage = (url?: string | null): boolean =>
  !!url && url.startsWith(MEDIA_PATH_PREFIX);

/** URL for `url` in the requested size; external URLs and local assets pass through unchanged. */
export function resolveImageUrl(
  url?: string | null,
  size: ImageSize = "o",
): string | undefined {
  if (!url) return undefined;
  if (!isStoredImage(url)) return url;
  return `${url.split("?")[0]}?size=${size}`;
}

/** srcset so the browser picks the smallest stored variant that fits; only for stored images. */
export function imageSrcSet(url?: string | null): string | undefined {
  if (!isStoredImage(url)) return undefined;
  return IMAGE_SIZES.map(
    (size) => `${resolveImageUrl(url, size)} ${IMAGE_WIDTHS[size]}w`,
  ).join(", ");
}
