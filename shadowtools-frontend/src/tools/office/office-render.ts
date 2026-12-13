/**
 * True-to-look previews of Office files. The browser cannot draw PowerPoint / Word / Excel pages, so the preview sends
 * the file through the same LibreOffice conversion the "… to PDF" tools use and shows the resulting PDF. Results are
 * cached per File, so reopening a preview does not convert again. Callers fall back to the in-browser content preview
 * (office-preview.ts) when this fails (offline, rate limit, file too large, …).
 */
import type { JobResponse } from "@/models/catalog/catalog.model";
import { getToken } from "@/utils/local-storage/token";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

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

async function convert(file: Blob, filename: string, tool: string): Promise<Blob> {
  const form = new FormData();
  form.append("tool", tool);
  form.append("options", "{}");
  form.append("files", file, filename);
  // fetch, not the shared axios client: its JSON default would send the upload as JSON (415). Same call as the tool page.
  const token = getToken();
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${API}/api/v1/public/jobs`, { method: "POST", body: form, headers });
  const body = (await res.json().catch(() => ({}))) as { success?: boolean; data?: JobResponse };
  const job = body.data;
  if (!res.ok || !body.success || !job?.downloadUrl) throw new Error(job?.errorMessage || "The file could not be rendered.");
  const pdf = await fetch(`${API}${job.downloadUrl}`, { headers });
  if (!pdf.ok) throw new Error("The rendered pages could not be downloaded.");
  const blob = await pdf.blob();
  return blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
}

/** PDF rendering of an Office file (PowerPoint, Word, Excel; old binary formats included). */
export function renderOfficeAsPdf(file: Blob, filename: string): Promise<Blob> {
  const tool = officeRenderTool(filename);
  if (!tool) return Promise.reject(new Error("No renderer for this file type."));
  let pending = cache.get(file);
  if (!pending) {
    pending = convert(file, filename, tool);
    cache.set(file, pending);
    pending.catch(() => cache.delete(file)); // a failed attempt may succeed later
  }
  return pending;
}
