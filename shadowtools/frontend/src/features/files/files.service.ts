/* Image upload helpers. Files go through the backend, which stores them in Resource Storage; URLs are built in lib/media.ts. */
import { tError } from "@/lib/errors";
import { clampPercent } from "@/lib/progress";
import { mediaUrl, type ImageSize } from "@/lib/media";
import { axiosClientWithAuth } from "@/utils/axios";

/** What the backend returns: one size gives `url`, three sizes give `urls`. Links are relative. */
export interface UploadResponse {
  url?: string;
  urls?: Partial<Record<ImageSize, string>>;
}

/** An uploaded image: save `path` on the entity, render it with mediaUrl(). */
export interface UploadedImage {
  /** Relative storage path (/media/<project>/<yyyy-MM>/<uuid>). */
  path: string;
  /** Full public URLs on the media host. */
  url: string;
  thumbUrl: string;
  mediumUrl: string;
  largeUrl: string;
}

/** Turns an upload response into the image URLs used by the UI. */
export function toUploadedImage(raw: UploadResponse): UploadedImage {
  const path = (raw.urls?.o ?? raw.url ?? "").split("?")[0];
  const url = mediaUrl(path, "o") ?? "";
  return {
    path,
    url,
    thumbUrl: mediaUrl(path, "sm") ?? url,
    mediumUrl: mediaUrl(path, "md") ?? url,
    largeUrl: url,
  };
}

/** Largest image upload in MB. */
export const MAX_IMAGE_MB = 5;

/** Returns a translated problem message for an unusable image, or null when it is fine. */
export function validateImage(file: File): string | null {
  if (!file.type.startsWith("image/")) return tError("files.notImage");
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return tError("files.imageTooBig", { mb: MAX_IMAGE_MB });
  return null;
}

/** Uploads one image; the backend stores it in three sizes (sm, md, o). */
export async function uploadImage(file: File, onProgress?: (pct: number) => void): Promise<UploadedImage> {
  const body = new FormData();
  body.append("file", file);
  onProgress?.(1);
  const res = await axiosClientWithAuth.post("/api/v1/files/upload/multi", body, {
    onUploadProgress: (e) => {
      if (e.total && e.total > 0) {
        onProgress?.(clampPercent(Math.round((e.loaded / e.total) * 100), 1, 99));
      }
    },
  });
  onProgress?.(100);
  return toUploadedImage(res.data.data);
}

/** Deletes a stored image by its id (the last part of its path); refused while an account still uses it. */
export async function deleteImage(id: string): Promise<void> {
  await axiosClientWithAuth.delete(`/api/v1/files/${id}`);
}
