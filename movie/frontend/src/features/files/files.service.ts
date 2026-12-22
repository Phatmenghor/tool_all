import type { AxiosProgressEvent } from "axios";
import { axiosClientWithAuth } from "@/utils/axios";
import type { ApiResponse } from "@/lib/api-contract";
import type { ImageSize } from "@/lib/files";

const UPLOAD_TIMEOUT_MS = 60_000;

/** Variant URLs returned by /api/v1/files/upload/multi. */
export type UploadedVariants = Record<ImageSize, string>;

function uploadOptions(onProgress?: (value: number) => void) {
  return {
    timeout: UPLOAD_TIMEOUT_MS,
    onUploadProgress: (event: AxiosProgressEvent) => {
      if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100));
    },
  };
}

/** Uploads one image and returns its storage path (/media/<project>/<yyyy-MM>/<uuid>). */
export async function uploadFile(
  file: File,
  progress: (value: number) => void,
  variants: "SMALL" | "BOTH" = "BOTH",
) {
  const form = new FormData();
  form.set("file", file);
  form.set("variants", variants);
  const response = await axiosClientWithAuth.post<ApiResponse<{ url: string }>>(
    "/api/v1/files/upload",
    form,
    uploadOptions(progress),
  );
  return response.data.data;
}

/** Uploads one image and returns the URL of each stored size. */
export async function uploadFileVariants(
  file: File,
  progress?: (value: number) => void,
) {
  const form = new FormData();
  form.set("file", file);
  const response = await axiosClientWithAuth.post<ApiResponse<{ urls: UploadedVariants }>>(
    "/api/v1/files/upload/multi",
    form,
    uploadOptions(progress),
  );
  return response.data.data;
}
