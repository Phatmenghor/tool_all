"use client";

/* Result list for file tools: one row per processed file with preview, copy and download, plus Download all. */
import { Archive, Check, CheckCircle2, Copy, Download, Eye } from "lucide-react";
import { useMemo, useState } from "react";
import { AppButton } from "@/components/custom";
import { formatBytes } from "@/components/tools/file-dropzone";
import { FilePreviewModal, isPreviewableFile, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { ClientBatchItem, ClientToolOutput } from "@/tools/types";
import { FilePreview } from "../viewers/file-preview";

/** The rows for an output: the engine's own items, or one synthesized row from a single file / text result. */
export function batchItemsOf(output: ClientToolOutput | null, fallbackName: string): ClientBatchItem[] {
  if (!output) return [];
  if (output.items && output.items.length > 0) return output.items;
  if (!output.file && output.text === undefined) return [];
  const name = output.file?.name ?? `${fallbackName}.txt`;
  const mime = output.file?.mime ?? "text/plain";
  const blob = output.file
    ? output.file.content instanceof Blob
      ? output.file.content
      : new Blob([output.file.content], { type: mime })
    : new Blob([output.text ?? ""], { type: `${mime};charset=utf-8` });
  const summary = typeof output.json?.summary === "string" ? output.json.summary : undefined;
  return [
    { input: name, status: "ok", outputName: name, mime, sizeBytes: blob.size, blob, text: output.text, ...(summary ? { summary } : {}) },
  ];
}

/** List of results for a multi-file run, with per-file download. */
export function BatchResults({
  output,
  fallbackName,
  onDownloadAll,
  downloading,
}: {
  output: ClientToolOutput;
  fallbackName: string;
  onDownloadAll?: () => void;
  downloading?: boolean;
}) {
  const { t } = useOptionalI18n();
  const items = useMemo(() => batchItemsOf(output, fallbackName), [output, fallbackName]);
  const [preview, setPreview] = useState<FilePreviewTarget | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [selected, setSelected] = useState(0);
  const ok = items.filter((i) => i.status === "ok");
  const current = items[Math.min(selected, items.length - 1)];

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="client-batch-results">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          {t(items.length === 1 ? "workspace.readyResultsOne" : "workspace.readyResults", { count: items.length })}
        </p>
        {ok.length > 1 && onDownloadAll && (
          <AppButton
            type="button"
            size="sm"
            loading={downloading}
            loadingText={t("workspace.downloading")}
            leftIcon={<Archive className="h-3.5 w-3.5" />}
            onClick={onDownloadAll}
            data-testid="download-all"
          >
            {t("workspace.downloadAllZip", { count: ok.length })}
          </AppButton>
        )}
      </div>
      <ul
        className={cn("shrink-0 divide-y divide-border/50 overflow-auto", items.length > 1 ? "max-h-[45%]" : "")}
        data-testid="client-result-grid"
      >
        {items.map((item, idx) => {
          const failed = item.status === "error";
          const name = failed ? item.input : (item.outputName ?? item.input);
          return (
            <li
              key={`${item.input}-${idx}`}
              data-testid={`client-result-row-${idx}`}
              className={cn(
                "flex flex-wrap items-center gap-2 px-3 py-2",
                failed && "bg-destructive/5",
                idx === selected && !failed && items.length > 1 && "bg-primary/5",
              )}
            >
              <span className={cn("h-2 w-2 shrink-0 rounded-full", failed ? "bg-destructive" : "bg-emerald-500")} aria-hidden="true" />
              <AppButton
                bare
                type="button"
                disabled={failed}
                onClick={() => setSelected(idx)}
                className="min-w-0 flex-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <p className="truncate text-sm font-medium" title={name}>
                  {name}
                </p>
                {failed ? (
                  <p className="break-words text-xs font-medium text-destructive">{item.error}</p>
                ) : (
                  (item.sizeBytes !== undefined || item.summary) && (
                    <p className="truncate text-xs tabular-nums text-muted-foreground">
                      {item.sizeBytes !== undefined ? formatBytes(item.sizeBytes) : ""}
                      {item.summary ? `${item.sizeBytes !== undefined ? " · " : ""}${item.summary}` : ""}
                    </p>
                  )
                )}
              </AppButton>
              {!failed && (
                <div className="flex shrink-0 items-center gap-1">
                  {item.blob && isPreviewableFile(name) && (
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      data-testid={`client-result-preview-${idx}`}
                      title={t("nUp.previewFile")}
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => setPreview({ file: item.blob!, filename: name, subtitle: item.input })}
                    >
                      <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                    </AppButton>
                  )}
                  {item.text !== undefined && (
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      title={t("workspace.copy")}
                      leftIcon={copiedIdx === idx ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(item.text ?? "");
                          setCopiedIdx(idx);
                          window.setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 1500);
                        } catch {
                          /* clipboard blocked */
                        }
                      }}
                    >
                      <span className="sr-only sm:not-sr-only">{copiedIdx === idx ? t("workspace.copied") : t("workspace.copy")}</span>
                    </AppButton>
                  )}
                  {item.blob && (
                    <AppButton
                      type="button"
                      variant="soft"
                      size="sm"
                      data-testid={`client-result-download-${idx}`}
                      title={t("workspace.download")}
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                      onClick={() => {
                        try {
                          saveBlobAs(item.blob!, name);
                        } catch {
                          /* empty */
                        }
                      }}
                    >
                      <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
                    </AppButton>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="min-h-0 flex-1 border-t border-border/60">
        {current?.status === "ok" && current.blob ? (
          <FilePreview
            blob={current.blob}
            name={current.outputName ?? current.input}
            mime={current.mime ?? current.blob.type ?? "application/octet-stream"}
          />
        ) : null}
      </div>
      <FilePreviewModal target={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
