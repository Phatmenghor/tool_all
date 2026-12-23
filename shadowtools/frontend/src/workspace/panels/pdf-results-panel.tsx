"use client";

/* Results of a PDF tool: one row per output (size before and after, pages, Download), the selected PDF shown page by page, images as a gallery, Office files through the shared previewer. */
import { Archive, CheckCircle2, Download, Eye, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { AppButton } from "@/components/custom";
import { formatBytes } from "@/components/tools/file-dropzone";
import { FilePreviewModal, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { BatchResultItem } from "@/tools/pdf";
import { useObjectUrl } from "../viewers/file-preview";
import { PagesBigPreview } from "../viewers/pages-big-preview";
import { PagesPicker } from "../viewers/pages-picker";

interface Props {
  results: BatchResultItem[];
  /** Name and size of every file the visitor added, to show "before → after". */
  sources: { name: string; size: number }[];
  zipping: boolean;
  onDownloadAll: () => void;
  onError: (message: string) => void;
}

const outBlob = (r: BatchResultItem): Blob | null =>
  r.kind === "images" ? r.zipBlob : r.kind === "tables" || r.kind === "comparison" ? null : r.blob;
const outSize = (r: BatchResultItem): number => (r.kind === "tables" ? 0 : r.sizeBytes);

/** Total size of the inputs a result came from (Merge names every input, joined by " + "). */
function sourceBytes(r: BatchResultItem, sources: Props["sources"]): number | null {
  const names = r.sourceName.split(" + ");
  let total = 0;
  for (const n of names) {
    const s = sources.find((x) => x.name === n);
    if (!s) return null;
    total += s.size;
  }
  return total;
}

function PdfViewer({ blob, name, pageCount }: { blob: Blob; name: string; pageCount: number }) {
  const file = useMemo(() => new File([blob], name, { type: "application/pdf" }), [blob, name]);
  const [page, setPage] = useState(1);
  const files = useMemo(() => [{ id: name, name, file, pageCount }], [file, name, pageCount]);
  return (
    <div
      className="grid h-full min-h-0 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:grid-rows-1"
      data-testid="result-pdf-viewer"
    >
      <div className="min-h-0 border-b border-border/60 md:border-b-0 md:border-r">
        <PagesBigPreview file={file} name={name} pageCount={pageCount} page={page} onPage={setPage} />
      </div>
      <div className="min-h-0">
        <PagesPicker files={files} fileIndex={0} onFileIndex={() => undefined} activePage={page} onActivePage={setPage} mode="view" />
      </div>
    </div>
  );
}

function ImageTile({
  blob,
  name,
  page,
  onSave,
  saveLabel,
}: {
  blob: Blob;
  name: string;
  page: number;
  onSave: () => void;
  saveLabel: string;
}) {
  const url = useObjectUrl(blob);
  return (
    <li className="min-w-0 space-y-1.5 rounded-xl border border-border/60 bg-background p-2">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name} className="w-full rounded-md border border-border object-contain" loading="lazy" />
      )}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium">
          {name} · {formatBytes(blob.size)}
        </span>
        <AppButton
          type="button"
          size="sm"
          variant="soft"
          leftIcon={<Download className="h-3 w-3" />}
          onClick={onSave}
          data-testid={`save-image-${page}`}
        >
          {saveLabel}
        </AppButton>
      </div>
    </li>
  );
}

/** Result list and preview for a PDF run. */
export function PdfResultsPanel({ results, sources, zipping, onDownloadAll, onError }: Props) {
  const { t } = useOptionalI18n();
  const [selected, setSelected] = useState(0);
  const [viewFile, setViewFile] = useState<FilePreviewTarget | null>(null);
  const cur = results[Math.min(selected, results.length - 1)];

  const save = (blob: Blob, name: string) => {
    try {
      saveBlobAs(blob, name);
    } catch (e) {
      onError(e instanceof Error ? e.message : t("pdfws.saveFailed"));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="batch-pdf-results">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          {t(results.length === 1 ? "workspace.readyResultsOne" : "workspace.readyResults", { count: results.length })}
        </p>
        {results.length > 1 && (
          <AppButton
            type="button"
            size="sm"
            loading={zipping}
            loadingText={t("workspace.downloading")}
            leftIcon={<Archive className="h-3.5 w-3.5" />}
            onClick={onDownloadAll}
            data-testid="download-all"
          >
            {t("workspace.downloadAllZip", { count: results.length })}
          </AppButton>
        )}
      </div>

      <ul
        className={cn("shrink-0 divide-y divide-border/50 overflow-auto", results.length > 3 ? "max-h-40" : "")}
        data-testid="batch-pdf-result-grid"
      >
        {results.map((r, idx) => {
          const before = sourceBytes(r, sources);
          const size = outSize(r);
          const delta = before && size ? Math.round(((size - before) / before) * 100) : null;
          const blob = outBlob(r);
          const name = r.kind === "tables" ? `${r.baseName}.csv` : r.outputName;
          return (
            <li
              key={r.id}
              className={cn("flex flex-wrap items-center gap-2 px-3 py-2", idx === selected && results.length > 1 && "bg-primary/5")}
              data-testid={`client-result-row-${idx}`}
            >
              <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <AppButton
                bare
                type="button"
                onClick={() => setSelected(idx)}
                className="min-w-0 flex-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <p className="truncate text-sm font-medium" title={name}>
                  {name}
                </p>
                <p className="truncate text-xs tabular-nums text-muted-foreground" data-testid={`result-meta-${idx}`}>
                  {before !== null && size > 0
                    ? `${formatBytes(before)} → ${formatBytes(size)}${delta !== null ? ` (${delta > 0 ? "+" : ""}${delta}%)` : ""}`
                    : size > 0
                      ? formatBytes(size)
                      : ""}
                  {r.kind === "pdf" ? ` · ${t("pdfws.pagesCount", { count: r.pageCount })}${r.summary ? ` · ${r.summary}` : ""}` : ""}
                  {r.kind === "file" ? ` · ${r.mimeLabel}${r.summary ? ` · ${r.summary}` : ""}` : ""}
                  {r.kind === "images" ? ` · ${r.images.length} ${r.unitLabel ?? t("pdfws.renderedPages")}` : ""}
                </p>
              </AppButton>
              <div className="flex shrink-0 items-center gap-1">
                {r.kind === "file" && (
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => setViewFile({ file: r.blob, filename: r.outputName })}
                    data-testid={`client-result-preview-${idx}`}
                  >
                    <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                  </AppButton>
                )}
                {blob && (
                  <AppButton
                    type="button"
                    variant="soft"
                    size="sm"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => save(blob, name)}
                    data-testid={`client-result-download-${idx}`}
                  >
                    <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
                  </AppButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="min-h-0 flex-1 border-t border-border/60 bg-muted/10">
        {cur?.kind === "pdf" && <PdfViewer key={cur.id} blob={cur.blob} name={cur.outputName} pageCount={cur.pageCount} />}
        {cur?.kind === "images" && (
          <ul
            className="grid h-full grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] content-start gap-3 overflow-y-auto p-3"
            data-testid="result-images"
          >
            {cur.images.map((im) => (
              <ImageTile
                key={im.filename}
                blob={im.blob}
                name={im.filename}
                page={im.pageNumber}
                saveLabel={t("workspace.download")}
                onSave={() => save(im.blob, im.filename)}
              />
            ))}
          </ul>
        )}
        {cur?.kind === "file" && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <FileText className="h-12 w-12 text-primary" aria-hidden="true" />
            <p className="max-w-full truncate text-sm font-medium" title={cur.outputName}>
              {cur.outputName}
            </p>
            <p className="text-xs text-muted-foreground">
              {cur.mimeLabel} · {formatBytes(cur.sizeBytes)}
              {cur.summary ? ` · ${cur.summary}` : ""}
            </p>
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={() => setViewFile({ file: cur.blob, filename: cur.outputName })}
            >
              {t("nUp.previewFile")}
            </AppButton>
          </div>
        )}
      </div>
      <FilePreviewModal target={viewFile} onClose={() => setViewFile(null)} />
    </div>
  );
}
