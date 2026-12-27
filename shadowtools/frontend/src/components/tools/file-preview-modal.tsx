"use client";

/** File preview modal component (tools area). */
import { AppImage } from "@/components/custom/app-image";
import * as React from "react";
import { useLatest } from "@/hooks/use-latest";
import JSZip from "jszip";
import { ArrowLeft, Check, Code2, Copy, Download, Eye, FileQuestion, FileText } from "lucide-react";

import { AppButton } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { formatBytes } from "@/components/tools/file-dropzone";
import { PreviewModal } from "@/components/tools/preview-modal";
import { PreviewLoader, type PreviewStep } from "@/components/tools/preview-loader";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { PageViewer, SlideViewer, SpreadsheetViewer, type PageImage } from "@/components/tools/office-viewers";
import { DOCX_RE, PPTX_RE, XLSX_RE, type SheetPreview } from "@/tools/office/office-preview";

const IMAGE_RE = /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/i;
const HTML_RE = /\.html?$/i;
const MD_RE = /\.(md|markdown)$/i;
const TIFF_RE = /\.tiff?$/i;
const TEXT_RE =
  /\.(txt|md|json|webmanifest|manifest|geojson|ndjson|jsonl|map|csv|tsv|xml|ya?ml|sql|log|diff|patch|ini|toml|conf|cfg|properties|env|srt|vtt|ics|vcf|tex|rst|graphql|gql|prisma|tf|hcl|js|mjs|cjs|jsx|ts|tsx|css|scss|less|py|java|kt|c|h|cpp|hpp|cs|go|rs|rb|php|sh|bash|zsh|bat|ps1|gitignore|gitattributes|editorconfig|dockerignore|htaccess|lock|sum)$/i;
const VIDEO_RE = /\.(mp4|m4v|webm|ogv|mov|mkv)$/i;
const AUDIO_RE = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba)$/i;
const MEDIA_MIME: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  opus: "audio/ogg",
  weba: "audio/webm",
};

/** Line / word / character counts for a text preview. */
function textCounts(text: string) {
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

/**
 * Every named file can be opened in the preview: PDFs, images, Office files, media and text show their content;
 * any other type opens an info card (name, type, size) with Download.
 */
export function isPreviewableFile(filename?: string | null): boolean {
  return Boolean(filename && filename.trim());
}

/** The file (or archive entry) the preview modal shows. */
export interface FilePreviewTarget {
  /** The file, when it is already in the browser. */
  file?: Blob;
  /**
   * Or how to fetch it (e.g. a processed result): the modal opens at once and shows the download, with progress,
   * as the first loading step. Called once per opening.
   */
  loadFile?: (onProgress: (pct: number) => void) => Promise<Blob>;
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
  /** note: shown above the pages, e.g. when an Office file was rendered to PDF for the preview */
  | { kind: "pdf"; url: string; note?: string }
  | { kind: "image"; url: string }
  /** Multi-page images browsers cannot show natively (TIFF), decoded to one PNG per page. */
  | { kind: "frames"; urls: string[]; sizes: { width: number; height: number }[] }
  | { kind: "html"; text: string }
  | { kind: "text"; text: string }
  | { kind: "markdown"; text: string; html: string }
  | { kind: "zip"; entries: ZipEntryItem[] }
  | { kind: "sheets"; sheets: SheetPreview[]; note?: string }
  /** PowerPoint: images of the real slides */
  | { kind: "deck"; slides: PageImage[] }
  /** Word (and old .xls): images of the real pages */
  | { kind: "pages"; pages: PageImage[] }
  | { kind: "slides"; slides: { lines: string[]; imageUrls: string[] }[]; note?: string }
  | { kind: "docx"; text: string; html: string; note?: string }
  | { kind: "video"; url: string }
  | { kind: "audio"; url: string }
  | { kind: "unsupported" };

function safeSave(blob: Blob, filename: string, fallbackMessage: string) {
  try {
    saveBlobAs(blob, filename);
  } catch (e) {
    showToast.error(e instanceof Error ? e.message : fallbackMessage);
  }
}

/** Same as safeSave, but lets the button show its loading spinner for a moment while the browser takes the file. */
async function saveWithBusy(name: string, blob: Blob, setBusy: (name: string | null) => void, fallbackMessage: string) {
  setBusy(name);
  await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
  safeSave(blob, name, fallbackMessage);
  window.setTimeout(() => setBusy(null), 400);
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

/** Props of FilePreviewModal. */
export interface FilePreviewModalProps {
  target: FilePreviewTarget | null;
  onClose: () => void;
}

/**
 * Shared Preview Modal for any File / Blob across Dropzone, ToolWorkspace, and ResultPanel:
 * supports PDFs, images, ZIP archives (image galleries + inner file inspection), HTML, text/JSON/CSV and code,
 * Word / Excel / PowerPoint (content read in the browser), video and audio. Any other type gets an info card.
 */
export function FilePreviewModal({ target, onClose }: FilePreviewModalProps) {
  const { t } = useOptionalI18n();
  const tRef = useLatest(t);
  const [drillTarget, setDrillTarget] = React.useState<FilePreviewTarget | null>(null);
  const [loaded, setLoaded] = React.useState<LoadedPreview | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [htmlSourceMode, setHtmlSourceMode] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [savingEntry, setSavingEntry] = React.useState<string | null>(null);
  const [mediaError, setMediaError] = React.useState(false);
  const [steps, setSteps] = React.useState<PreviewStep[]>([]);
  /** The file being shown (the target's file, or the one fetched with loadFile). */
  const [file, setFile] = React.useState<Blob | null>(null);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setDrillTarget(null);
    setHtmlSourceMode(false);
  }, [target]);

  const active = drillTarget ?? target;

  React.useEffect(() => {
    if (!active) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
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
      setMediaError(false);
      setSteps([]);
      setFile(active.file ?? null);

      // real loading steps, shown by the loader: each new step marks the previous one done
      let list: PreviewStep[] = [];
      const step = {
        begin(label: string) {
          list = [
            ...list.map((s) => (s.status === "active" ? { ...s, status: "done" as const, pct: undefined } : s)),
            { label, status: "active" },
          ];
          if (!cancelled) setSteps(list);
        },
        progress(pct: number) {
          const last = list[list.length - 1];
          if (!last || last.pct === pct) return;
          list = [...list.slice(0, -1), { ...last, pct }];
          if (!cancelled) setSteps(list);
        },
      };

      const name = active.filename.trim();
      try {
        let file: Blob;
        if (active.file) {
          file = active.file;
        } else if (active.loadFile) {
          step.begin(tRef.current("filePreview.downloading"));
          file = await active.loadFile((pct) => step.progress(pct));
          if (cancelled) return;
          setFile(file);
        } else {
          throw new Error(tRef.current("filePreview.nothing"));
        }
        if (/\.pdf$/i.test(name) || file.type === "application/pdf") {
          // files unpacked from a ZIP carry no type; without one the browser shows the raw PDF bytes as text
          const pdf = file.type === "application/pdf" ? file : new Blob([file], { type: "application/pdf" });
          const url = URL.createObjectURL(pdf);
          urlsToRevoke.push(url);
          if (!cancelled) setLoaded({ kind: "pdf", url });
          return;
        }
        // HEIC/HEIF cannot be decoded by Chromium/Firefox: decode in the browser for preview, falling back to info card
        const heic = /\.(heic|heif)$/i.test(name) || /image\/hei[cf]/.test(file.type);
        if (heic) {
          try {
            step.begin(tRef.current("filePreview.heic"));
            const { renderHeicAsJpg } = await import("@/tools/office/office-render");
            const jpg = await renderHeicAsJpg(file, name);
            if (cancelled) return;
            const url = URL.createObjectURL(jpg);
            urlsToRevoke.push(url);
            if (!cancelled) setLoaded({ kind: "image", url });
            return;
          } catch {
            if (!cancelled) setLoaded({ kind: "unsupported" });
            return;
          }
        }
        if (!TIFF_RE.test(name) && file.type !== "image/tiff" && (IMAGE_RE.test(name) || file.type.startsWith("image/"))) {
          const ext = name.split(".").pop()?.toLowerCase() ?? "png";
          const img = file.type
            ? file
            : new Blob([file], { type: ext === "svg" ? "image/svg+xml" : `image/${ext === "jpg" ? "jpeg" : ext}` });
          const url = URL.createObjectURL(img);
          urlsToRevoke.push(url);
          if (!cancelled) setLoaded({ kind: "image", url });
          return;
        }
        if (VIDEO_RE.test(name) || AUDIO_RE.test(name) || /^(video|audio)\//.test(file.type)) {
          const ext = name.split(".").pop()?.toLowerCase() ?? "";
          const media = file.type ? file : new Blob([file], { type: MEDIA_MIME[ext] ?? "" });
          const url = URL.createObjectURL(media);
          urlsToRevoke.push(url);
          const isAudio = AUDIO_RE.test(name) || media.type.startsWith("audio/");
          if (!cancelled) setLoaded({ kind: isAudio ? "audio" : "video", url });
          return;
        }
        // Office files look like their app: Excel as a spreadsheet grid (read in the browser), PowerPoint as a slide
        // show and Word as pages (pages rendered in the browser, drawn with pdf.js). When that is not
        // possible, the content read in the browser is shown instead (below).
        let fallbackNote: string | undefined;
        if (XLSX_RE.test(name)) {
          try {
            const { readXlsxSheets } = await import("@/tools/office/office-preview");
            step.begin(tRef.current("filePreview.readingWorkbook"));
            const sheets = await readXlsxSheets(file);
            if (!cancelled) setLoaded({ kind: "sheets", sheets });
            return;
          } catch {
            if (cancelled) return; // unreadable workbook: try the page rendering next
          }
        }
        const { officeRenderTool, renderOfficeAsPdf } = await import("@/tools/office/office-render");
        if (officeRenderTool(name)) {
          const isDeck = /\.(pptx|ppt)$/i.test(name);
          try {
            step.begin(tRef.current(isDeck ? "filePreview.renderingSlides" : "filePreview.renderingPages"));
            const pdf = await renderOfficeAsPdf(file, name);
            if (cancelled) return;
            step.begin(tRef.current(isDeck ? "filePreview.drawingSlides" : "filePreview.drawingPages"));
            step.progress(0);
            const { renderPdfPagesToImages } = await import("@/tools/pdf/pdf-shared");
            const images = await renderPdfPagesToImages(pdf, "preview", { format: "jpeg", dpi: 110, quality: 85 }, (pct) =>
              step.progress(pct),
            );
            const pages: PageImage[] = images.map((img) => {
              const url = URL.createObjectURL(img.blob);
              urlsToRevoke.push(url);
              return { url, width: img.width, height: img.height };
            });
            if (!cancelled) setLoaded(/\.(pptx|ppt)$/i.test(name) ? { kind: "deck", slides: pages } : { kind: "pages", pages });
            return;
          } catch {
            if (cancelled) return;
            fallbackNote = tRef.current("filePreview.pageViewFailed");
            step.begin(tRef.current("filePreview.readingContent"));
          }
        }
        if (PPTX_RE.test(name)) {
          const { readPptxSlides } = await import("@/tools/office/office-preview");
          const slides = (await readPptxSlides(file)).map((sl) => {
            const imageUrls = sl.images.map((b) => URL.createObjectURL(b));
            urlsToRevoke.push(...imageUrls);
            return { lines: sl.lines, imageUrls };
          });
          if (!cancelled) setLoaded({ kind: "slides", slides, note: fallbackNote });
          return;
        }
        if (DOCX_RE.test(name)) {
          const [{ readDocxHtml }, { default: DOMPurify }] = await Promise.all([
            import("@/tools/office/office-preview"),
            import("dompurify"),
          ]);
          const doc = await readDocxHtml(file);
          const html = DOMPurify.sanitize(doc.html, { ALLOWED_URI_REGEXP: /^data:image\/(png|jpeg|gif|bmp|webp|svg\+xml);base64,/i });
          if (!cancelled) setLoaded({ kind: "docx", text: doc.text, html: markdownDoc(html), note: fallbackNote });
          return;
        }
        if (HTML_RE.test(name)) {
          const text = await file.text();
          if (!cancelled) setLoaded({ kind: "html", text });
          return;
        }
        if (TIFF_RE.test(name) || file.type === "image/tiff") {
          const { decodeTiffFrames } = await import("@/tools/pdf/convert-extra-engines");
          const frames = await decodeTiffFrames(file);
          const urls = frames.map((f) => URL.createObjectURL(new Blob([f.png as BlobPart], { type: "image/png" })));
          urlsToRevoke.push(...urls);
          if (!cancelled) setLoaded({ kind: "frames", urls, sizes: frames.map((f) => ({ width: f.width, height: f.height })) });
          return;
        }
        if (MD_RE.test(name) || file.type === "text/markdown") {
          const text = await file.text();
          const [{ marked }, { default: DOMPurify }] = await Promise.all([import("marked"), import("dompurify")]);
          const html = DOMPurify.sanitize(await marked.parse(text, { gfm: true }));
          if (!cancelled) setLoaded({ kind: "markdown", text, html: markdownDoc(html) });
          return;
        }
        if (TEXT_RE.test(name) || file.type.startsWith("text/")) {
          const text = await file.text();
          if (!cancelled) setLoaded({ kind: "text", text });
          return;
        }
        if (/\.zip$/i.test(name) || file.type.includes("zip")) {
          const zip = await JSZip.loadAsync(await file.arrayBuffer());
          const entries: ZipEntryItem[] = [];
          for (const entry of Object.values(zip.files)) {
            if (entry.dir) continue;
            const blob = await entry.async("blob");
            const base = entry.name.split("/").pop() || entry.name;
            const isImage = IMAGE_RE.test(base);
            let imageUrl: string | undefined;
            if (isImage) {
              const ext = base.split(".").pop()?.toLowerCase() ?? "png";
              const mime = ext === "svg" ? "image/svg+xml" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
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
        if (fallbackNote) throw new Error(tRef.current("filePreview.previewFailedDownload"));
        if (!cancelled) setLoaded({ kind: "unsupported" });
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : tRef.current("filePreview.previewFailed"));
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
  }, [active, tRef]);

  const title = active?.filename ?? "";
  const subtitle = active ? (active.subtitle ?? (file ? formatBytes(file.size) : undefined)) : undefined;
  const isFullHeightFrame =
    loaded?.kind === "pdf" ||
    loaded?.kind === "docx" ||
    loaded?.kind === "sheets" ||
    loaded?.kind === "deck" ||
    loaded?.kind === "pages" ||
    ((loaded?.kind === "html" || loaded?.kind === "markdown") && !htmlSourceMode);
  const counts =
    loaded && (loaded.kind === "text" || loaded.kind === "markdown" || loaded.kind === "html" || loaded.kind === "docx")
      ? textCounts(loaded.text)
      : null;
  const fileExt = (active?.filename.includes(".") ? active.filename.split(".").pop() : "")?.toUpperCase() ?? "";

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
                className="h-[var(--control-md)] gap-1 px-2.5"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                onClick={() => setDrillTarget(null)}
              >
                <span className="hidden sm:inline">{t("toolUi.backToZip")}</span>
              </AppButton>
            )}
            {(loaded?.kind === "html" || loaded?.kind === "markdown") && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                className="h-[var(--control-md)] w-[var(--control-md)] gap-0 rounded-xl px-0 sm:w-auto sm:gap-1.5 sm:px-3"
                leftIcon={<Code2 className="h-3.5 w-3.5" />}
                onClick={() => setHtmlSourceMode((p) => !p)}
              >
                <span className="sr-only sm:not-sr-only">{htmlSourceMode ? t("filePreview.visual") : t("filePreview.source")}</span>
              </AppButton>
            )}
            {(loaded?.kind === "text" || loaded?.kind === "html" || loaded?.kind === "markdown" || loaded?.kind === "docx") && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                className="h-[var(--control-md)] w-[var(--control-md)] gap-0 rounded-xl px-0 sm:w-auto sm:gap-1.5 sm:px-3"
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
              className="h-[var(--control-md)] w-[var(--control-md)] gap-0 rounded-xl px-0 sm:w-auto sm:gap-1.5 sm:px-3.5"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              loading={downloading}
              disabled={!file || downloading}
              onClick={async () => {
                if (!file || downloading) return;
                setDownloading(true);
                try {
                  safeSave(file, active.filename, t("filePreview.saveFailed"));
                  await new Promise<void>((r) => window.setTimeout(r, 250));
                } finally {
                  setDownloading(false);
                }
              }}
            >
              <span className="sr-only sm:not-sr-only">{downloading ? t("workspace.downloading") : t("workspace.download")}</span>
            </AppButton>
          </div>
        )
      }
    >
      {loading && active && <PreviewLoader filename={active.filename} steps={steps} />}

      {loadError && <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{loadError}</p>}

      {!loading && !loadError && loaded && "note" in loaded && loaded.note && (
        <p className="mb-2 text-[11px] text-muted-foreground" data-testid="preview-note">
          {loaded.note}
        </p>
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
          <AppImage local src={loaded.url} alt={title} className="max-h-[75dvh] w-auto max-w-full rounded-lg object-contain shadow-sm" />
        </div>
      )}

      {!loading &&
        !loadError &&
        loaded?.kind === "html" &&
        (htmlSourceMode ? (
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
        ))}

      {!loading && !loadError && loaded?.kind === "frames" && (
        <div className="space-y-4" data-testid="preview-frames">
          <p className="text-[11px] text-muted-foreground">
            {t(loaded.urls.length === 1 ? "filePreview.pageCountOne" : "filePreview.pageCount", { n: loaded.urls.length })}
          </p>
          {loaded.urls.map((url, i) => (
            <figure key={url} className="space-y-1.5">
              <div className="flex justify-center rounded-xl border border-border/60 bg-background/80 p-2 sm:p-4">
                <AppImage
                  local
                  src={url}
                  alt={t("filePreview.pageAlt", { title, n: i + 1 })}
                  className="max-h-[75dvh] w-auto max-w-full rounded-md object-contain shadow-sm"
                />
              </div>
              <figcaption className="text-center text-[11px] tabular-nums text-muted-foreground">
                {t("filePreview.pageOf", { n: i + 1, total: loaded.urls.length })} · {loaded.sizes[i].width} × {loaded.sizes[i].height} px
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {!loading && !loadError && counts && (
        <p className="mb-2 text-[11px] tabular-nums text-muted-foreground" data-testid="preview-counts">
          {t("filePreview.counts", {
            lines: counts.lines.toLocaleString(),
            words: counts.words.toLocaleString(),
            chars: counts.chars.toLocaleString(),
          })}
        </p>
      )}

      {!loading &&
        !loadError &&
        loaded?.kind === "markdown" &&
        (htmlSourceMode ? (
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
        ))}

      {!loading && !loadError && loaded?.kind === "text" && (
        <pre className="h-full overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-background p-4 font-mono text-xs leading-relaxed">
          {loaded.text}
        </pre>
      )}

      {!loading && !loadError && loaded?.kind === "zip" && (
        <div className="space-y-4">
          {loaded.entries.length === 0 ? (
            <p className="rounded-xl border border-border/60 bg-background p-6 text-center text-sm text-muted-foreground">
              {t("toolUi.zipEmpty")}
            </p>
          ) : (
            <>
              {loaded.entries.some((e) => e.isImage) && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {loaded.entries
                    .filter((e) => e.isImage)
                    .map((entry) => (
                      <div key={entry.name} className="shadow-2xs space-y-2 rounded-xl border border-border/60 bg-background p-2.5">
                        <AppButton
                          bare
                          onClick={() => setDrillTarget({ file: entry.blob, filename: entry.name })}
                          className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-border/40 bg-muted/20"
                        >
                          <AppImage local src={entry.imageUrl} alt={entry.name} className="max-h-full max-w-full object-contain" />
                        </AppButton>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium" title={entry.name}>
                            {entry.name.split("/").pop()}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <AppButton
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-[var(--control-sm)] w-[var(--control-sm)]"
                              aria-label={t("toolAssist.previewName", { name: entry.name })}
                              onClick={() => setDrillTarget({ file: entry.blob, filename: entry.name })}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </AppButton>
                            <AppButton
                              type="button"
                              size="sm"
                              variant="soft"
                              className="h-[var(--control-sm)] px-2"
                              leftIcon={<Download className="h-3 w-3" />}
                              loading={savingEntry === entry.name}
                              disabled={savingEntry !== null}
                              onClick={() => void saveWithBusy(entry.name, entry.blob, setSavingEntry, t("filePreview.saveFailed"))}
                            >
                              {t("filePreview.save")}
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
                              className="h-[var(--control-sm)] px-2"
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                              onClick={() => setDrillTarget({ file: entry.blob, filename: entry.name })}
                            >
                              {t("toolUi.preview")}
                            </AppButton>
                          )}
                          <AppButton
                            type="button"
                            size="sm"
                            variant="soft"
                            className="h-[var(--control-sm)] px-2.5"
                            leftIcon={<Download className="h-3 w-3" />}
                            loading={savingEntry === entry.name}
                            disabled={savingEntry !== null}
                            onClick={() => void saveWithBusy(entry.name, entry.blob, setSavingEntry, t("filePreview.saveFailed"))}
                          >
                            {t("filePreview.save")}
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

      {!loading && !loadError && loaded?.kind === "docx" && (
        <iframe
          title={title}
          sandbox=""
          srcDoc={loaded.html}
          className="min-h-0 w-full flex-1 rounded-xl border border-border/60 bg-white"
          data-testid="docx-frame"
        />
      )}

      {!loading && !loadError && loaded?.kind === "slides" && (
        <div className="space-y-4" data-testid="preview-slides">
          <p className="text-[11px] text-muted-foreground">
            {t(loaded.slides.length === 1 ? "filePreview.slideCountOne" : "filePreview.slideCount", { n: loaded.slides.length })}
          </p>
          {loaded.slides.length === 0 && (
            <p className="rounded-xl border border-border/60 bg-background p-6 text-center text-sm text-muted-foreground">
              {t("toolUi.noSlides")}
            </p>
          )}
          {loaded.slides.map((slide, i) => (
            <section
              key={i}
              className="shadow-2xs space-y-3 rounded-xl border border-border/60 bg-background p-4 sm:p-5"
              aria-label={t("filePreview.slideN", { n: i + 1 })}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t("filePreview.slideN", { n: i + 1 })}
              </p>
              {slide.lines.length === 0 && slide.imageUrls.length === 0 && (
                <p className="text-sm italic text-muted-foreground">{t("filePreview.noText")}</p>
              )}
              {slide.lines.map((line, k) => (
                <p key={k} className={k === 0 ? "text-base font-semibold text-foreground sm:text-lg" : "text-sm text-foreground/90"}>
                  {line}
                </p>
              ))}
              {slide.imageUrls.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {slide.imageUrls.map((url, k) => (
                    <div key={url} className="flex items-center justify-center rounded-lg border border-border/40 bg-muted/20 p-2">
                      <AppImage
                        local
                        src={url}
                        alt={t("filePreview.slidePicture", { n: i + 1, k: k + 1 })}
                        className="max-h-72 w-auto max-w-full object-contain"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {!loading && !loadError && loaded?.kind === "sheets" && <SpreadsheetViewer sheets={loaded.sheets} />}

      {!loading && !loadError && loaded?.kind === "deck" && <SlideViewer slides={loaded.slides} title={title} />}

      {!loading && !loadError && loaded?.kind === "pages" && <PageViewer pages={loaded.pages} title={title} />}

      {!loading && !loadError && (loaded?.kind === "video" || loaded?.kind === "audio") && (
        <div className="flex min-h-[30dvh] flex-col items-center justify-center gap-3 rounded-xl border border-border/60 bg-background/80 p-3 sm:p-6">
          {mediaError ? (
            <p className="text-center text-sm text-muted-foreground">{t("toolUi.cannotPlay")}</p>
          ) : loaded.kind === "video" ? (
            <video
              src={loaded.url}
              controls
              preload="metadata"
              className="max-h-[70dvh] w-full rounded-lg bg-black"
              onError={() => setMediaError(true)}
            />
          ) : (
            <audio src={loaded.url} controls preload="metadata" className="w-full max-w-xl" onError={() => setMediaError(true)} />
          )}
        </div>
      )}

      {!loading && !loadError && loaded?.kind === "unsupported" && active && (
        <div
          className="flex flex-col items-center gap-3 rounded-xl border border-border/60 bg-background p-6 text-center sm:p-8"
          data-testid="preview-info"
        >
          <FileQuestion className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
          <div className="space-y-1">
            <p className="break-all text-sm font-semibold text-foreground">{active.filename}</p>
            <p className="text-xs text-muted-foreground">
              {fileExt ? t("filePreview.fileExt", { ext: fileExt }) : t("filePreview.file")}
              {file ? ` · ${formatBytes(file.size)}` : ""}
              {file?.type ? ` · ${file.type}` : ""}
            </p>
          </div>
          <p className="max-w-md text-sm text-muted-foreground">{t("filePreview.unsupported")}</p>
        </div>
      )}
    </PreviewModal>
  );
}
