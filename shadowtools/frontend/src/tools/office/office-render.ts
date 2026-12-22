import { getApiBaseUrl } from "@/config/env";
/**
 * True-to-look previews of Office files. The browser cannot draw PowerPoint / Word / Excel pages, so the preview sends
 * the file through the same LibreOffice conversion the "… to PDF" tools use and shows the resulting PDF. Results are
 * cached per File, so reopening a preview does not convert again. Callers fall back to the in-browser content preview
 * (office-preview.ts) when this fails (offline, rate limit, file too large, …).
 */
import type { JobResponse } from "@/features/catalogs/catalogs.model";
import { getToken } from "@/utils/local-storage/token";

const API = getApiBaseUrl();

const RENDER_TOOL: [RegExp, string][] = [
  [/\.(pptx|ppt)$/i, "powerpoint-to-pdf"],
  [/\.(docx|doc)$/i, "word-to-pdf"],
  [/\.(xlsx|xls)$/i, "excel-to-pdf"],
];

/** The conversion tool that can render this file as PDF pages, if any. */
export function officeRenderTool(filename: string): string | null {
  return RENDER_TOOL.find(([re]) => re.test(filename.trim()))?.[1] ?? null;
}

const cache = new WeakMap<Blob, Promise<Blob>>();
const heicCache = new WeakMap<Blob, Promise<Blob>>();

async function runPreviewJob(
  file: Blob,
  filename: string,
  tool: string,
  optionsJson: string,
  fallbackMime: string,
): Promise<Blob> {
  const form = new FormData();
  form.append("tool", tool);
  form.append("options", optionsJson);
  form.append("files", file, filename);
  // fetch, not the shared axios client: its JSON default would send the upload as JSON (415). Same call as the tool page.
  const token = getToken();
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${API}/api/v1/public/jobs`, { method: "POST", body: form, headers });
  const body = (await res.json().catch(() => ({}))) as { success?: boolean; data?: JobResponse };
  const job = body.data;
  if (!res.ok || !body.success || !job?.downloadUrl) throw new Error(job?.errorMessage || "The file could not be rendered.");
  const dl = await fetch(`${API}${job.downloadUrl}`, { headers });
  if (!dl.ok) throw new Error("The rendered preview could not be downloaded.");
  const blob = await dl.blob();
  return blob.type === fallbackMime ? blob : new Blob([blob], { type: fallbackMime });
}

/** PDF rendering of an Office file (PowerPoint, Word, Excel; old binary formats included). */
export function renderOfficeAsPdf(file: Blob, filename: string): Promise<Blob> {
  const tool = officeRenderTool(filename);
  if (!tool) return Promise.reject(new Error("No renderer for this file type."));
  let pending = cache.get(file);
  if (!pending) {
    pending = runPreviewJob(file, filename, tool, "{}", "application/pdf");
    cache.set(file, pending);
    pending.catch(() => cache.delete(file)); // a failed attempt may succeed later
  }
  return pending;
}

/** JPEG preview of a HEIC/HEIF image via the server's libheif converter (cached per Blob). */
export function renderHeicAsJpg(file: Blob, filename: string): Promise<Blob> {
  let pending = heicCache.get(file);
  if (!pending) {
    pending = runPreviewJob(file, filename, "heic-to-jpg", '{"quality":82}', "image/jpeg");
    heicCache.set(file, pending);
    pending.catch(() => heicCache.delete(file));
  }
  return pending;
}
