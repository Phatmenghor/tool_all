/** Helpers for export result. */
import { mimeForFilename, saveBlobAs } from "@/lib/download";

export type ExportFormat = "original" | "txt" | "pdf" | "json" | "md" | "csv" | "html";

export const DEFAULT_EXPORT_FORMATS: ExportFormat[] = ["txt", "pdf", "json", "md", "csv", "html"];

export interface ExportResultOptions {
  text?: string;
  data?: Record<string, unknown> | null;
  filename?: string;
  title?: string;
  format: ExportFormat;
}

export interface ExportResultOutput {
  filename: string;
  mime: string;
  size: number;
}

export function getExtension(filename?: string): string | null {
  if (!filename) return null;
  const trimmed = filename.trim();
  const dot = trimmed.lastIndexOf(".");
  if (dot <= 0 || dot === trimmed.length - 1) return null;
  return trimmed.slice(dot + 1).toLowerCase();
}

export function stripExtension(filename: string): string {
  const clean = filename.trim() || "result";
  const dot = clean.lastIndexOf(".");
  return dot > 0 ? clean.slice(0, dot) : clean;
}

function tryParseObject(raw?: string): Record<string, unknown> | Array<unknown> | null {
  if (!raw) return null;
  const t = raw.trim();
  if (!(t.startsWith("{") || t.startsWith("["))) return null;
  try {
    const parsed = JSON.parse(t);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown> | Array<unknown>) : null;
  } catch {
    return null;
  }
}

function stringifyPrimitive(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

function flattenEntries(data: Record<string, unknown>, prefix = ""): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(v)) {
      out.push([key, v.map((item) => stringifyPrimitive(item)).join("; ")]);
    } else if (typeof v === "object") {
      out.push(...flattenEntries(v as Record<string, unknown>, key));
    } else {
      out.push([key, String(v)]);
    }
  }
  return out;
}

export function formatAsText(text?: string, data?: Record<string, unknown> | null): string {
  if (text && text.trim()) return text;
  if (data) {
    return flattenEntries(data)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");
  }
  return "";
}

export function formatAsJson(text?: string, data?: Record<string, unknown> | null): string {
  if (data) return JSON.stringify(data, null, 2);
  const parsed = tryParseObject(text);
  if (parsed !== null) return JSON.stringify(parsed, null, 2);
  return JSON.stringify({ content: text ?? "" }, null, 2);
}

export function formatAsMarkdown(text?: string, data?: Record<string, unknown> | null, title?: string): string {
  const heading = title ? `# ${title}\n\n` : "";
  const structured = data ?? (tryParseObject(text) as Record<string, unknown> | null);
  if (structured && !Array.isArray(structured)) {
    const rows = flattenEntries(structured)
      .map(([k, v]) => `- **${k}**: ${v}`)
      .join("\n");
    return `${heading}${rows}\n`;
  }
  const body = formatAsText(text, data);
  return `${heading}\`\`\`\n${body}\n\`\`\`\n`;
}

function csvCell(val: string): string {
  if (/[",\r\n]/.test(val)) return `"${val.replace(/"/g, '""')}"`;
  return val;
}

export function formatAsCsv(text?: string, data?: Record<string, unknown> | null): string {
  const structured = data ?? tryParseObject(text);
  if (Array.isArray(structured) && structured.length > 0 && typeof structured[0] === "object" && structured[0] !== null) {
    const cols = Array.from(
      structured.reduce<Set<string>>((set, item) => {
        if (item && typeof item === "object") {
          for (const k of Object.keys(item as Record<string, unknown>)) set.add(k);
        }
        return set;
      }, new Set()),
    );
    const lines = [cols.map(csvCell).join(",")];
    for (const row of structured) {
      const rec = (row ?? {}) as Record<string, unknown>;
      lines.push(cols.map((c) => csvCell(stringifyPrimitive(rec[c]))).join(","));
    }
    return lines.join("\n") + "\n";
  }
  if (structured && !Array.isArray(structured)) {
    const lines = ["Field,Value", ...flattenEntries(structured).map(([k, v]) => `${csvCell(k)},${csvCell(v)}`)];
    return lines.join("\n") + "\n";
  }
  const rawLines = (text ?? "").replace(/\r\n/g, "\n").split("\n");
  const lines = ["Line,Text", ...rawLines.map((line, i) => `${i + 1},${csvCell(line)}`)];
  return lines.join("\n") + "\n";
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatAsHtml(text?: string, data?: Record<string, unknown> | null, title = "Result"): string {
  const safeTitle = escapeHtml(title);
  const structured = data ?? (tryParseObject(text) as Record<string, unknown> | null);
  const body =
    structured && !Array.isArray(structured)
      ? `<table><tbody>${flattenEntries(structured)
          .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
          .join("")}</tbody></table>`
      : `<pre>${escapeHtml(formatAsText(text, data))}</pre>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 900px; margin: 2rem auto; padding: 0 1rem; color: #111827; line-height: 1.5; }
  h1 { font-size: 1.25rem; margin-bottom: 1rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { border: 1px solid #e5e7eb; padding: 0.5rem 0.75rem; text-align: left; vertical-align: top; }
  th { background: #f9fafb; width: 32%; font-weight: 600; }
  pre { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 1rem; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, monospace; font-size: 0.85rem; }
</style>
</head>
<body>
<h1>${safeTitle}</h1>
${body}
</body>
</html>
`;
}

export async function buildPdfBlob(content: string, title?: string): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  if (title) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    const headerLines = doc.splitTextToSize(title, maxWidth) as string[];
    for (const line of headerLines) {
      doc.text(line, margin, y);
      y += 18;
    }
    y += 8;
  }

  doc.setFont("courier", "normal");
  doc.setFontSize(10);
  const lineHeight = 14;
  const body = content || " ";

  for (const rawLine of body.replace(/\r\n/g, "\n").split("\n")) {
    const wrapped = doc.splitTextToSize(rawLine || " ", maxWidth) as string[];
    for (const wLine of wrapped) {
      if (y > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(wLine, margin, y);
      y += lineHeight;
    }
  }

  return doc.output("blob");
}

const MIME_MAP: Record<Exclude<ExportFormat, "original">, string> = {
  txt: "text/plain;charset=utf-8",
  pdf: "application/pdf",
  json: "application/json;charset=utf-8",
  md: "text/markdown;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  html: "text/html;charset=utf-8",
};

/** Exports tool output in the selected format (`txt`, `pdf`, `json`, `md`, `csv`, `html`, or `original`) via `saveBlobAs`. */
export async function exportResultFile({
  text,
  data,
  filename = "result.txt",
  title,
  format,
}: ExportResultOptions): Promise<ExportResultOutput> {
  const base = stripExtension(filename);

  if (format === "original") {
    const raw = formatAsText(text, data);
    const mime = mimeForFilename(filename);
    const contentType = mime === "application/octet-stream" ? "text/plain;charset=utf-8" : `${mime};charset=utf-8`;
    const blob = new Blob([raw], { type: contentType });
    saveBlobAs(blob, filename);
    return { filename, mime: blob.type, size: blob.size };
  }

  if (format === "pdf") {
    const textBody = formatAsText(text, data);
    const blob = await buildPdfBlob(textBody, title ?? filename);
    const outName = `${base}.pdf`;
    saveBlobAs(blob, outName);
    return { filename: outName, mime: MIME_MAP.pdf, size: blob.size };
  }

  let content = "";
  switch (format) {
    case "txt":
      content = formatAsText(text, data);
      break;
    case "json":
      content = formatAsJson(text, data);
      break;
    case "md":
      content = formatAsMarkdown(text, data, title ?? base);
      break;
    case "csv":
      content = formatAsCsv(text, data);
      break;
    case "html":
      content = formatAsHtml(text, data, title ?? base);
      break;
  }

  const outName = `${base}.${format}`;
  const mime = MIME_MAP[format];
  const blob = new Blob([content], { type: mime });
  saveBlobAs(blob, outName);
  return { filename: outName, mime: blob.type, size: blob.size };
}
