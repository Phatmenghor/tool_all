"use client";

/* Preview for a file result or an uploaded file: image, PDF, audio, video, or an icon card for the rest. */
import { AppImage } from "@/components/custom";
import { FileIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { formatBytes } from "@/components/tools/file-dropzone";
import { cn } from "@/lib/utils";

/** Creates an object URL for a file and frees it on change. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

/** Preview of an image, PDF or text file. */
export function FilePreview({ blob, name, mime, className }: { blob: Blob; name: string; mime: string; className?: string }) {
  const url = useObjectUrl(blob);
  const kind = mime.startsWith("image/")
    ? "image"
    : mime === "application/pdf"
      ? "pdf"
      : mime.startsWith("audio/")
        ? "audio"
        : mime.startsWith("video/")
          ? "video"
          : "file";
  return (
    <div
      className={cn("flex h-full min-h-0 flex-col items-center justify-center gap-3 overflow-auto bg-muted/20 p-4", className)}
      data-testid="file-preview"
    >
      {url && kind === "image" && (
        <AppImage
          local
          src={url}
          alt={name}
          className="max-h-full max-w-full rounded-lg border bg-[repeating-conic-gradient(var(--muted)_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] object-contain"
        />
      )}
      {url && kind === "pdf" && <iframe src={url} title={name} className="h-full w-full rounded-lg border bg-background" />}
      {url && kind === "audio" && <audio src={url} controls className="w-full max-w-md" />}
      {url && kind === "video" && <video src={url} controls className="max-h-full max-w-full rounded-lg" />}
      {kind === "file" && <FileIcon className="h-12 w-12 text-primary" aria-hidden="true" />}
      <p className="max-w-full truncate text-sm font-medium" title={name}>
        {name}
      </p>
      <p className="text-xs text-muted-foreground">{formatBytes(blob.size)}</p>
    </div>
  );
}
