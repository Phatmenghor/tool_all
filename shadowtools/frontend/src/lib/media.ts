/** Helpers for media. */
import { followPageHost, getMediaUrl } from "@/config/env";
/* The ONE place that turns a stored image reference into a URL the browser can load.
 * Images live in Resource Storage and are served from NEXT_PUBLIC_MEDIA_URL as
 * /media/<project>/<yyyy-mm>/<uuid>?size=sm|md|o. The browser never talks to storage with a key:
 * uploads go through the backend (see lib/files.ts) and only the returned public URL is used here. */

export type ImageSize = "sm" | "md" | "o";

const IMAGE_SIZES: readonly ImageSize[] = ["sm", "md", "o"];
/** Width in px of each size, used for srcset. "o" (original) is capped by the storage service. */
const SIZE_WIDTH: Record<ImageSize, number> = { sm: 160, md: 640, o: 1600 };

export const MEDIA_BASE_URL = getMediaUrl();

const MEDIA_PREFIX = "/media/";

/** A stored media-host URL written with localhost follows the page's host, like MEDIA_BASE_URL. Other URLs are left as they are. */
function localised(ref: string): string {
  const moved = followPageHost(ref) ?? ref;
  return moved.startsWith(`${MEDIA_BASE_URL}${MEDIA_PREFIX}`) ? moved : ref;
}

/** True when the reference points at Resource Storage (a /media/ path or a URL on the media host). */
export function isMediaPath(ref?: string | null): boolean {
  if (!ref) return false;
  return ref.startsWith(MEDIA_PREFIX) || localised(ref).startsWith(`${MEDIA_BASE_URL}${MEDIA_PREFIX}`);
}

function withSize(url: string, size: ImageSize): string {
  const [base] = url.split("?");
  return `${base}?size=${size}`;
}

/**
 * Absolute URL for an image in the requested size.
 * - /media/... paths and media-host URLs get the media host and ?size=
 * - any other absolute URL (e.g. a Google avatar) is returned untouched
 */
export function mediaUrl(ref?: string | null, size: ImageSize = "o"): string | undefined {
  if (!ref) return undefined;
  if (ref.startsWith(MEDIA_PREFIX)) return withSize(`${MEDIA_BASE_URL}${ref}`, size);
  if (isMediaPath(ref)) return withSize(localised(ref), size);
  return ref;
}

/** srcset so the browser picks the right stored size by screen width; undefined for non-media images. */
export function mediaSrcSet(ref?: string | null): string | undefined {
  if (!isMediaPath(ref)) return undefined;
  return IMAGE_SIZES.map((s) => `${mediaUrl(ref, s)} ${SIZE_WIDTH[s]}w`).join(", ");
}
