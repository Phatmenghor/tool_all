/** File kind component (tools area). */
import {
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Presentation,
  type LucideIcon,
} from "lucide-react";

/** Icon and accent colour of a file, by type (the tile on result cards and preview loaders). */
export function fileKind(filename: string | null | undefined): { Icon: LucideIcon; tone: string } {
  const ext = (filename ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return { Icon: FileText, tone: "bg-error/10 text-error ring-error/20" };
  if (["zip", "7z", "rar", "tar", "gz"].includes(ext))
    return { Icon: FileArchive, tone: "bg-warning/10 text-warning ring-warning/20" };
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "tif", "tiff", "ico", "avif", "heic", "heif"].includes(ext))
    return { Icon: FileImage, tone: "bg-processing/10 text-processing ring-processing/20" };
  if (["doc", "docx", "odt", "rtf"].includes(ext))
    return { Icon: FileText, tone: "bg-info/10 text-info ring-info/20" };
  if (["xls", "xlsx", "ods", "csv", "tsv"].includes(ext))
    return { Icon: FileSpreadsheet, tone: "bg-success/10 text-success ring-success/20" };
  if (["ppt", "pptx", "odp"].includes(ext))
    return { Icon: Presentation, tone: "bg-warning/10 text-warning ring-warning/20" };
  if (["mp3", "wav", "ogg", "m4a", "flac", "opus", "aac"].includes(ext))
    return { Icon: FileAudio, tone: "bg-processing/10 text-processing ring-processing/20" };
  if (["mp4", "webm", "mov", "mkv", "avi", "m4v"].includes(ext))
    return { Icon: FileVideo, tone: "bg-network/10 text-network ring-network/20" };
  if (ext === "json") return { Icon: FileJson, tone: "bg-pending/10 text-pending ring-pending/20" };
  if (["html", "htm", "xml", "md", "txt", "yaml", "yml", "sql"].includes(ext))
    return { Icon: FileCode, tone: "bg-muted text-muted-foreground ring-border" };
  return { Icon: FileIcon, tone: "bg-primary/10 text-primary ring-primary/20" };
}

/** Upper-case extension for a file tile ("PDF"), or "" when there is none or it is too long to fit. */
export function fileExtLabel(filename: string | null | undefined): string {
  const name = filename ?? "";
  if (!name.includes(".")) return "";
  const ext = name.split(".").pop()!.toUpperCase();
  return ext.length <= 4 ? ext : "";
}
