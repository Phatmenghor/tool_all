/** Helpers for admin test files. */
import fs from "node:fs";
import path from "node:path";

/** Per-tool test inputs live in testing/images/<catalog-slug>. PDF tools use the larger testing/pdfs set. */
export const TEST_CATALOG_FOLDERS = new Set([
  "pdf-tools",
  "image-tools",
  "video-tools",
  "audio-tools",
  "text-tools",
  "document-office-tools",
  "file-archive-tools",
  "data-csv-tools",
  "qr-barcode-tools",
  "developer-tools",
  "calculator-tools",
  "unit-conversion-tools",
  "date-time-tools",
  "color-tools",
  "security-privacy-tools",
]);
/** Shared default samples (testing/fixtures) offered to any tool whose accept list fits. */
const SAMPLE_FOLDERS: Record<string, string> = {
  "sample-root": "",
  "sample-archive": "archive",
  "sample-data": "data",
  "sample-font": "font",
  "sample-img": "img",
  "sample-office": "office",
  "sample-pdf": "pdf",
};
export const ALLOWED_TEST_FOLDERS = new Set([...TEST_CATALOG_FOLDERS, ...Object.keys(SAMPLE_FOLDERS), "negative-tests"]);

export interface TestFileEntry {
  folder: string;
  name: string;
  size: number;
  mime: string;
  previewable: boolean;
  url: string;
}

export interface TestFilesListResponse {
  available: boolean;
  folder: string;
  matched: TestFileEntry[];
  compatible: TestFileEntry[];
  negative: TestFileEntry[];
}

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".apng": "image/apng",
  ".txt": "text/plain;charset=utf-8",
  ".pdf": "application/pdf",
  ".csv": "text/csv;charset=utf-8",
  ".tsv": "text/tab-separated-values;charset=utf-8",
  ".json": "application/json",
  ".md": "text/markdown;charset=utf-8",
  ".html": "text/html;charset=utf-8",
  ".zip": "application/zip",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".avi": "video/x-msvideo",
  ".m4v": "video/x-m4v",
  ".flac": "audio/flac",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".wma": "audio/x-ms-wma",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const INLINE_PREVIEW_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".svg", ".ico", ".apng"]);

export function isTestFilesEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ENABLE_ADMIN_TEST_FILES === "true";
}

export function getTestImagesRoot(cwd = process.cwd()): string {
  const parentCandidate = path.resolve(cwd, "..", "testing", "images");
  if (fs.existsSync(parentCandidate)) return parentCandidate;
  const localCandidate = path.resolve(cwd, "testing", "images");
  if (fs.existsSync(localCandidate)) return localCandidate;
  return parentCandidate;
}

/** Resolve the on-disk directory for a folder key. */
export function folderDir(root: string, folder: string): string {
  if (folder === "pdf-tools") {
    const curated = path.join(root, "pdf-tools");
    if (fs.existsSync(curated)) return curated;
    const pdfs = path.resolve(root, "..", "pdfs");
    if (fs.existsSync(pdfs)) return pdfs;
  }
  if (folder in SAMPLE_FOLDERS) return path.resolve(root, "..", "fixtures", SAMPLE_FOLDERS[folder]);
  return path.join(root, folder);
}

function extOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

export function mimeForFilename(name: string): string {
  return MIME_BY_EXT[extOf(name)] ?? "application/octet-stream";
}

export function isInlineImagePreviewable(name: string): boolean {
  return INLINE_PREVIEW_EXT.has(extOf(name));
}

export function matchesToolSlug(filename: string, slug: string): boolean {
  if (!slug) return false;
  const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}(?:-\\d+)?\\.[^.]+$`, "i").test(filename);
}

export function naturalSortNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function toEntry(folder: string, name: string, dirPath: string): TestFileEntry {
  const full = path.join(dirPath, name);
  const stat = fs.statSync(full);
  return {
    folder,
    name,
    size: stat.size,
    mime: mimeForFilename(name),
    previewable: isInlineImagePreviewable(name),
    url: `/api/admin/test-files?folder=${encodeURIComponent(folder)}&file=${encodeURIComponent(name)}`,
  };
}

function readFolderFiles(root: string, folder: string): TestFileEntry[] {
  const dirPath = folderDir(root, folder);
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => d.name)
    .sort(naturalSortNames)
    .map((name) => toEntry(folder, name, dirPath));
}

export function listTestFilesForTool({
  catalog,
  slug,
  accept = [],
  rootDir,
}: {
  catalog: string;
  slug: string;
  accept?: string[];
  rootDir?: string;
}): TestFilesListResponse {
  const root = rootDir ?? getTestImagesRoot();
  const empty = { available: false, folder: "", matched: [], compatible: [], negative: [] };
  if (!TEST_CATALOG_FOLDERS.has(catalog)) return empty;

  const normalizedAccept = accept.map((a) => a.trim().toLowerCase()).filter(Boolean);
  const anyType = normalizedAccept.length === 0 || normalizedAccept.includes("*");
  const isAccepted = (name: string) => anyType || normalizedAccept.includes(extOf(name));

  const allEntries = readFolderFiles(root, catalog);
  const seen = new Set(allEntries.map((e) => e.name));
  // Shared default samples fill in for catalogs/tools without a dedicated file.
  const samples = Object.keys(SAMPLE_FOLDERS)
    .flatMap((f) => readFolderFiles(root, f))
    .filter((e) => {
      if (seen.has(e.name)) return false;
      seen.add(e.name);
      return true;
    });
  const matched = allEntries.filter((e) => matchesToolSlug(e.name, slug) && isAccepted(e.name));
  const compatible = [
    ...allEntries.filter((e) => !matchesToolSlug(e.name, slug) && isAccepted(e.name)),
    ...samples.filter((e) => isAccepted(e.name)),
  ];
  const negative = readFolderFiles(root, "negative-tests");
  if (matched.length + compatible.length === 0) return empty;

  return {
    available: true,
    folder: catalog,
    matched,
    compatible,
    negative,
  };
}

export function resolveSafeTestFilePath(folder: string, filename: string, rootDir?: string): string | null {
  if (!ALLOWED_TEST_FOLDERS.has(folder)) return null;
  if (!filename || path.basename(filename) !== filename) return null;
  if (filename.includes("/") || filename.includes("\\") || filename.includes("..")) return null;

  const root = rootDir ?? getTestImagesRoot();
  const folderPath = folderDir(root, folder);
  const filePath = path.resolve(folderPath, filename);
  if (!filePath.startsWith(folderPath + path.sep)) return null;
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
  return filePath;
}
