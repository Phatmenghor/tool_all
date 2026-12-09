"use client";

import * as React from "react";
import JSZip from "jszip";
import { ArrowLeft, Check, Code2, Copy, Download, Eye, FileText, Loader2 } from "lucide-react";

import { AppButton } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { formatBytes } from "@/components/tools/file-dropzone";
import { PreviewModal } from "@/components/tools/preview-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";

const PREVIEWABLE_RE = /\.(pdf|png|jpe?g|webp|gif|svg|tiff?|zip|html?|txt|md|markdown|json|csv|tsv|xml|ya?ml|sql|log|diff|ini)$/i;
const IMAGE_RE = /\.(png|jpe?g|webp|gif|svg)$/i;
const HTML_RE = /\.html?$/i;
const MD_RE = /\.(md|markdown)$/i;
const TIFF_RE = /\.tiff?$/i;
const TEXT_RE = /\.(txt|md|json|csv|tsv|xml|ya?ml|sql|log|diff|ini)$/i;

/** Line / word / character counts for a text preview. */
export function textCounts(text: string) {
  return { lines: text ? text.split(/\r?\n/).length : 0, words: (text.match(/\S+/g) ?? []).length, chars: text.length };
}

/** A readable standalone page for rendered Markdown (shown in a sandboxed frame). */
function markdownDoc(body: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body{font:15px/1.65 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937;max-width:820px;margin:0 auto;padding:28px 32px;word-wrap:break-word}
h1,h2,h3,h4{line-height:1.25;margin:1.4em 0 .5em;color:#111827}h1{font-size:1.9em;border-bottom:1px solid #e5e7eb;padding-bottom:.3em}h2{font-size:1.45em;border-bottom:1px solid #f0f1f3;padding-bottom:.25em}
code{background:#f3f4f6;padding:.15em .35em;border-radius:4px;font:13px ui-monospace,SFMono-Regular,Consolas,monospace}
pre{background:#f6f8fa;padding:14px;border-radius:8px;overflow:auto}pre code{background:none;padding:0}
blockquote{margin:0;padding:0 1em;color:#6b7280;border-left:4px solid #e5e7eb}
table{border-collapse:collapse;margin:1em 0}th,td{border:1px solid #e5e7eb;padding:6px 12px}th{background:#f9fafb}
img{max-width:100%}a{color:#2563eb}hr{border:0;border-top:1px solid #e5e7eb;margin:1.6em 0}
</style></head><body>${body}</body></html>`;
}

export function isPreviewableFile(filename?: string | null): boolean {
  return Boolean(filename && PREVIEWABLE_RE.test(filename.trim()));
}

export interface FilePreviewTarget {
  file: Blob;
  filename: string;
  subtitle?: string;
}

interface ZipEntryItem {
  name: string;
  sizeBytes: number;
  blob: Blob;
  isImage: boolean;
  previewable: boolean;
  imageUrl?: string;
}

type LoadedPreview =
  | { kind: "pdf"; url: string }
  | { kind: "image"; url: string }
  /** Multi-page images browsers cannot show natively (TIFF), decoded to one PNG per page. */
  | { kind: "frames"; urls: string[]; sizes: { width: number; height: number }[] }
  | { kind: "html"; text: string }
  | { kind: "text"; text: string }
  | { kind: "markdown"; text: string; html: string }
  | { kind: "zip"; entries: ZipEntryItem[] }
  | { kind: "unsupported" };


function safeSave(blob: Blob, filename: string) {
  try { saveBlobAs(blob, filename); } catch (e) { showToast.error(e instanceof Error ? e.message : "Could not save the file."); }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export interface FilePreviewModalProps {
  target: FilePreviewTarget | null;
  onClose: () => void;
}

/**
 * Shared Preview Modal for any File / Blob across Dropzone, ToolWorkspace, and ResultPanel:
 * supports PDFs, images, ZIP archives (image galleries + inner file inspection), HTML, and text/JSON/CSV.
 */
export function FilePreviewModal({ target, onClose }: FilePreviewModalProps) {
  const { t } = useOptionalI18n();
  const [drillTarget, setDrillTarget] = React.useState<FilePreviewTarget | null>(null);
  const [loaded, setLoaded] = React.useState<LoadedPreview | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [htmlSourceMode, setHtmlSourceMode] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    setDrillTarget(null);
    setHtmlSourceMode(false);
  }, [target]);

  const active = drillTarget ?? target;

  React.useEffect(() => {
    if (!active) {
      setLoaded(null);
      setLoadError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const urlsToRevoke: string[] = [];

    const load = async () => {
      setLoading(true);
      setLoadError(null);
      setLoaded(null);
      setHtmlSourceMode(false);

      const name = active.filename.trim();
      try {
        if (/\.pdf$/i.test(name) || active.file.type === "application/pdf") {
          // files unpacked from a ZIP carry no type; without one the browser shows the raw PDF bytes as text
          const pdf = active.file.type === "application/pdf" ? active.file : new Blob([active.file], { type: "application/pdf" });
          const url = URL.createObjectURL(pdf);
          urlsToRevoke.push(url);
          if (!cancelled) setLoaded({ kind: "pdf", url });
          return;
        }
        if (!TIFF_RE.test(name) && active.file.type !== "image/tiff" && (IMAGE_RE.test(name) || active.file.type.startsWith("image/"))) {
          const ext = name.split(".").pop()?.toLowerCase() ?? "png";
          const img = active.file.type ? active.file
            : new Blob([active.file], { type: ext === "svg" ? "image/svg+xml" : `image/${ext === "jpg" ? "jpeg" : ext}` });
          const url = URL.createObjectURL(img);
          urlsToRevoke.push(url);
          if (!cancelled) setLoaded({ kind: "image", url });
          return;
        }
        if (HTML_RE.test(name)) {
          const text = await active.file.text();
          if (!cancelled) setLoaded({ kind: "html", text });
          return;
        }
        if (TIFF_RE.test(name) || active.file.type === "image/tiff") {
          const { decodeTiffFrames } = await import("@/tools/pdf/convert-extra-engines");
          const frames = await decodeTiffFrames(active.file);
          const urls = frames.map((f) => URL.createObjectURL(new Blob([f.png as BlobPart], { type: "image/png" })));
          urlsToRevoke.push(...urls);
          if (!cancelled) setLoaded({ kind: "frames", urls, sizes: frames.map((f) => ({ width: f.width, height: f.height })) });
          return;
        }
        if (MD_RE.test(name) || active.file.type === "text/markdown") {
          const text = await active.file.text();
          const [{ marked }, { default: DOMPurify }] = await Promise.all([import("marked"), import("dompurify")]);
          const html = DOMPurify.sanitize(await marked.parse(text, { gfm: true }));
          if (!cancelled) setLoaded({ kind: "markdown", text, html: markdownDoc(html) });
          return;
        }
        if (TEXT_RE.test(name) || active.file.type.startsWith("text/")) {
          const text = await active.file.text();
          if (!cancelled) setLoaded({ kind: "text", text });
          return;
        }
        if (/\.zip$/i.test(name) || active.file.type.includes("zip")) {
          const zip = await JSZip.loadAsync(await active.file.arrayBuffer());
          const entries: ZipEntryItem[] = [];
          for (const entry of Object.values(zip.files)) {
            if (entry.dir) continue;
            const blob = await entry.async("blob");
            const base = entry.name.split("/").pop() || entry.name;
            const isImage = IMAGE_RE.test(base);
            let imageUrl: string | undefined;
            if (isImage) {
              const ext = base.split(".").pop()?.toLowerCase() ?? "png";
              const mime =
                ext === "svg"
                  ? "image/svg+xml"
                  : ext === "jpg" || ext === "jpeg"
                  ? "image/jpeg"
                  : `image/${ext}`;
              const typedBlob = blob.type ? blob : new Blob([blob], { type: mime });
              imageUrl = URL.createObjectURL(typedBlob);
              urlsToRevoke.push(imageUrl);
              entries.push({
                name: entry.name,
                sizeBytes: blob.size,
                blob: typedBlob,
                isImage: true,
                previewable: true,
                imageUrl,
              });
            } else {
              entries.push({
                name: entry.name,
                sizeBytes: blob.size,
                blob,
                isImage: false,
                previewable: isPreviewableFile(base),
              });
            }
          }
          if (!cancelled) setLoaded({ kind: "zip", entries });
          return;
        }
        if (!cancelled) setLoaded({ kind: "unsupported" });
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not preview this file.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      urlsToRevoke.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [active]);

  const title = active?.filename ?? "";
  const subtitle = active ? active.subtitle ?? formatBytes(active.file.size) : undefined;
  const isFullHeightFrame = loaded?.kind === "pdf" || ((loaded?.kind === "html" || loaded?.kind === "markdown") && !htmlSourceMode);
  const counts = loaded && (loaded.kind === "text" || loaded.kind === "markdown" || loaded.kind === "html") ? textCounts(loaded.text) : null;

  return (
    <PreviewModal
      open={!!target}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      subtitle={subtitle}
      bodyClassName={isFullHeightFrame ? "flex flex-col p-2 sm:p-4" : "p-3 sm:p-5"}
      headerActions={
        active && (
          <div className="flex items-center gap-1.5">
            {drillTarget && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1 px-2.5"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                onClick={() => setDrillTarget(null)}
              >
                <span className="hidden sm:inline">Back to ZIP</span>
              </AppButton>
            )}
            {(loaded?.kind === "html" || loaded?.kind === "markdown") && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                leftIcon={<Code2 className="h-3.5 w-3.5" />}
                onClick={() => setHtmlSourceMode((p) => !p)}
              >
                <span className="sr-only sm:not-sr-only">{htmlSourceMode ? "Visual" : "Source"}</span>
              </AppButton>
            )}
            {(loaded?.kind === "text" || loaded?.kind === "html" || loaded?.kind === "markdown") && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                onClick={() =>
                  void copyText(loaded.text).then((ok) => {
                    if (ok) {
                      setCopied(true);
                      showToast.success(t("workspace.copied"));
                      window.setTimeout(() => setCopied(false), 1500);
                    }
                  })
                }
              >
                <span className="sr-only sm:not-sr-only">{copied ? t("workspace.copied") : t("workspace.copy")}</span>
              </AppButton>
            )}
            <AppButton
              type="button"
              size="sm"
              className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-3"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => safeSave(active.file, active.filename)}
            >
              <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
            </AppButton>
          </div>
        )
      }
    >
      {loading && (
        <div className="flex h-56 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading preview...
        </div>
      )}

      {loadError && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{loadError}</p>
      )}

      {!loading && !loadError && loaded?.kind === "pdf" && (
        <iframe
          title={title}
          src={`${loaded.url}#view=Fit`}
          className="min-h-0 w-full flex-1 rounded-xl border border-border/60 bg-background"
        />
      )}

      {!loading && !loadError && loaded?.kind === "image" && (
        <div className="flex min-h-[55dvh] items-center justify-center rounded-xl border border-border/60 bg-background/80 p-3 sm:p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={loaded.url} alt={title} className="max-h-[75dvh] w-auto max-w-full rounded-lg object-contain shadow-sm" />
        </div>
      )}

      {!loading && !loadError && loaded?.kind === "html" && (
        htmlSourceMode ? (
          <pre className="h-full overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-background p-4 font-mono text-xs leading-relaxed">
            {loaded.text}
          </pre>
        ) : (
          <iframe
            title={title}
            sandbox=""
            srcDoc={loaded.text}
            className="min-h-0 w-full flex-1 rounded-xl border border-border/60 bg-white"
          />
        )
      )}

      {!loading && !loadError && loaded?.kind === "frames" && (
        <div className="space-y-4" data-testid="preview-frames">
          <p className="text-[11px] text-muted-foreground">{loaded.urls.length} page{loaded.urls.length === 1 ? "" : "s"}</p>
          {loaded.urls.map((url, i) => (
            <figure key={url} className="space-y-1.5">
              <div className="flex justify-center rounded-xl border border-border/60 bg-background/80 p-2 sm:p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`${title} page ${i + 1}`} className="max-h-[75dvh] w-auto max-w-full rounded-md object-contain shadow-sm" />
              </div>
              <figcaption className="text-center text-[11px] text-muted-foreground tabular-nums">
                Page {i + 1} of {loaded.urls.length} · {loaded.sizes[i].width} × {loaded.sizes[i].height} px
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {!loading && !loadError && counts && (
        <p className="mb-2 text-[11px] text-muted-foreground tabular-nums" data-testid="preview-counts">
          {counts.lines.toLocaleString()} lines · {counts.words.toLocaleString()} words · {counts.chars.toLocaleString()} characters
        </p>
      )}

      {!loading && !loadError && loaded?.kind === "markdown" && (
        htmlSourceMode ? (
          <pre className="h-full overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-background p-4 font-mono text-xs leading-relaxed">
            {loaded.text}
          </pre>
        ) : (
          <iframe
            title={title}
            sandbox=""
            srcDoc={loaded.html}
            className="min-h-0 w-full flex-1 rounded-xl border border-border/60 bg-white"
            data-testid="markdown-frame"
          />
        )
      )}

      {!loading && !loadError && loaded?.kind === "text" && (
        <pre className="h-full overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-background p-4 font-mono text-xs leading-relaxed">
          {loaded.text}
        </pre>
      )}

      {!loading && !loadError && loaded?.kind === "zip" && (
        <div className="space-y-4">
          {loaded.entries.length === 0 ? (
            <p className="rounded-xl border border-border/60 bg-background p-6 text-center text-sm text-muted-foreground">
              This ZIP archive is empty.
            </p>
          ) : (
            <>
              {loaded.entries.some((e) => e.isImage) && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {loaded.entries
                    .filter((e) => e.isImage)
                    .map((entry) => (
                      <div key={entry.name} className="space-y-2 rounded-xl border border-border/60 bg-background p-2.5 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => setDrillTarget({ file: entry.blob, filename: entry.name })}
                          className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-border/40 bg-muted/20"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={entry.imageUrl} alt={entry.name} className="max-h-full max-w-full object-contain" />
                        </button>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium" title={entry.name}>
                            {entry.name.split("/").pop()}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <AppButton
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              aria-label={`Preview ${entry.name}`}
                              onClick={() => setDrillTarget({ file: entry.blob, filename: entry.name })}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </AppButton>
                            <AppButton
                              type="button"
                              size="sm"
                              variant="soft"
                              className="h-7 px-2"
                              leftIcon={<Download className="h-3 w-3" />}
                              onClick={() => safeSave(entry.blob, entry.name)}
                            >
                              Save
                            </AppButton>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {loaded.entries.some((e) => !e.isImage) && (
                <ul className="divide-y divide-border/50 rounded-xl border border-border/60 bg-background px-3">
                  {loaded.entries
                    .filter((e) => !e.isImage)
                    .map((entry) => (
                      <li key={entry.name} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span className="truncate font-medium" title={entry.name}>
                            {entry.name}
                          </span>
                          <span className="shrink-0 text-muted-foreground">· {formatBytes(entry.sizeBytes)}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {entry.previewable && (
                            <AppButton
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2"
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                              onClick={() => setDrillTarget({ file: entry.blob, filename: entry.name })}
                            >
                              Preview
                            </AppButton>
                          )}
                          <AppButton
                            type="button"
                            size="sm"
                            variant="soft"
                            className="h-7 px-2.5"
                            leftIcon={<Download className="h-3 w-3" />}
                            onClick={() => safeSave(entry.blob, entry.name)}
                          >
                            Save
                          </AppButton>
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {!loading && !loadError && loaded?.kind === "unsupported" && (
        <div className="rounded-xl border border-border/60 bg-background p-6 text-center text-sm text-muted-foreground">
          Preview is not supported for this binary format. Use Download above to open it locally.
        </div>
      )}
    </PreviewModal>
  );
}
