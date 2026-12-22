import { uploadFile, uploadFileVariants } from "@/features/files";

export type { UploadedVariants } from "@/features/files";

export async function upload(file: File, progress: (value: number) => void, variants: "SMALL" | "BOTH" = "BOTH") {
  return (await uploadFile(file, progress, variants)).url;
}

export async function uploadMulti(file: File, progress?: (value: number) => void) {
  return (await uploadFileVariants(file, progress)).urls;
}
