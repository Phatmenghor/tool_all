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
  if (ext === "pdf") return { Icon: FileText, tone: "bg-red-500/10 text-red-600 ring-red-500/20 dark:text-red-400" };
  if (["zip", "7z", "rar", "tar", "gz"].includes(ext))
    return { Icon: FileArchive, tone: "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400" };
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "tif", "tiff", "ico", "avif", "heic", "heif"].includes(ext))
    return { Icon: FileImage, tone: "bg-violet-500/10 text-violet-600 ring-violet-500/20 dark:text-violet-400" };
  if (["doc", "docx", "odt", "rtf"].includes(ext))
    return { Icon: FileText, tone: "bg-blue-500/10 text-blue-600 ring-blue-500/20 dark:text-blue-400" };
  if (["xls", "xlsx", "ods", "csv", "tsv"].includes(ext))
    return { Icon: FileSpreadsheet, tone: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400" };
  if (["ppt", "pptx", "odp"].includes(ext))
    return { Icon: Presentation, tone: "bg-orange-500/10 text-orange-600 ring-orange-500/20 dark:text-orange-400" };
  if (["mp3", "wav", "ogg", "m4a", "flac", "opus", "aac"].includes(ext))
    return { Icon: FileAudio, tone: "bg-pink-500/10 text-pink-600 ring-pink-500/20 dark:text-pink-400" };
  if (["mp4", "webm", "mov", "mkv", "avi", "m4v"].includes(ext))
    return { Icon: FileVideo, tone: "bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400" };
  if (ext === "json") return { Icon: FileJson, tone: "bg-yellow-500/10 text-yellow-700 ring-yellow-500/20 dark:text-yellow-400" };
  if (["html", "htm", "xml", "md", "txt", "yaml", "yml", "sql"].includes(ext))
    return { Icon: FileCode, tone: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-300" };
  return { Icon: FileIcon, tone: "bg-primary/10 text-primary ring-primary/20" };
}

/** Upper-case extension for a file tile ("PDF"), or "" when there is none or it is too long to fit. */
export function fileExtLabel(filename: string | null | undefined): string {
  const name = filename ?? "";
  if (!name.includes(".")) return "";
  const ext = name.split(".").pop()!.toUpperCase();
  return ext.length <= 4 ? ext : "";
}
