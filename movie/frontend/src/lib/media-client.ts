import { axiosClientWithAuth } from "@/utils/axios";
import type { ApiResponse } from "@/lib/api-contract";
import type { ImageSize } from "@/lib/files";

const UPLOAD_TIMEOUT_MS = 60_000;

/** Variant URLs returned by /media/upload/multi. */
export type UploadedVariants = Record<ImageSize, string>;

function send<T>(
  path: string,
  file: File,
  onProgress?: (value: number) => void,
  variants?: "SMALL" | "BOTH",
) {
  const form = new FormData();
  form.set("file", file);
  if (variants) form.set("variants", variants);
  return axiosClientWithAuth.post<ApiResponse<T>>(path, form, {
    timeout: UPLOAD_TIMEOUT_MS,
    onUploadProgress: (event) => {
      if (event.total)
        onProgress?.(Math.round((event.loaded / event.total) * 100));
    },
  });
}

/** Uploads one image and returns its storage path (/media/<project>/<yyyy-MM>/<uuid>). */
export async function upload(
  file: File,
  progress: (value: number) => void,
  variants: "SMALL" | "BOTH" = "BOTH",
): Promise<string> {
  const response = await send<{ url: string }>(
    "/api/v1/media/upload",
    file,
    progress,
    variants,
  );
  return response.data.data.url;
}

/** Uploads one image and returns the URL of each stored size. */
export async function uploadMulti(
  file: File,
  progress?: (value: number) => void,
): Promise<UploadedVariants> {
  const response = await send<{ urls: UploadedVariants }>(
    "/api/v1/media/upload/multi",
    file,
    progress,
  );
  return response.data.data.urls;
}
