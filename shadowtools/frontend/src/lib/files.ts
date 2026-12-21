/* Image upload helpers. Files go through the backend, which stores them in Resource Storage; URLs are built in lib/media.ts. */
import { clampPercent } from "@/lib/progress";
import { mediaUrl } from "@/lib/media";
import { axiosClientWithAuth } from "@/utils/axios";

/** What the backend upload endpoints return per file. */
export interface UploadedImage {
  filename: string;
  /** Relative storage path (/media/<project>/<yyyy-MM>/<uuid>): save this on the entity, render it with mediaUrl(). */
  path: string;
  /** Full public URLs on the media host: original, small and medium variants. */
  url: string;
  thumbUrl: string;
  mediumUrl: string;
  largeUrl: string;
}

/** Keeps only the documented upload fields so callers never depend on extra backend data. */
export function toUploadedImage(raw: Partial<UploadedImage>): UploadedImage {
  const path = raw.path ?? "";
  const url = raw.url ?? mediaUrl(path, "o") ?? "";
  return {
    filename: raw.filename ?? "",
    path,
    url,
    thumbUrl: raw.thumbUrl ?? mediaUrl(path, "sm") ?? url,
    mediumUrl: raw.mediumUrl ?? mediaUrl(path, "md") ?? url,
    largeUrl: raw.largeUrl ?? url,
  };
}

export const MAX_IMAGE_MB = 5;

export function validateImage(file: File): string | null {
  if (!file.type.startsWith("image/")) return "Please choose an image file";
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `Image must be ${MAX_IMAGE_MB} MB or smaller`;
  return null;
}

export async function uploadImage(file: File, onProgress?: (pct: number) => void): Promise<UploadedImage> {
  const body = new FormData();
  body.append("file", file);
  onProgress?.(1);
  const res = await axiosClientWithAuth.post("/api/v1/files/upload", body, {
    onUploadProgress: (e) => {
      if (e.total && e.total > 0) {
        onProgress?.(clampPercent(Math.round((e.loaded / e.total) * 100), 1, 99));
      }
    },
  });
  onProgress?.(100);
  return toUploadedImage(res.data.data);
}

export async function uploadImages(files: File[]): Promise<UploadedImage[]> {
  const body = new FormData();
  files.forEach((f) => body.append("files", f));
  const res = await axiosClientWithAuth.post("/api/v1/files/upload-multiple", body);
  return (res.data.data as Partial<UploadedImage>[]).map(toUploadedImage);
}
