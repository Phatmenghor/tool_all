"use client";

/* What came out: one row per file with before / after sizes, a button to hear or see it in the stage, and real downloads. */
import { Archive, CheckCircle2, Download, Eye, TriangleAlert } from "lucide-react";
import { AppButton } from "@/components/custom";
import { useMemo } from "react";
import { formatBytes } from "@/components/tools/file-dropzone";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { ClientBatchItem, ClientToolOutput } from "@/tools/types";
import type { MediaT } from "./media-i18n";
import { labelOfKey, sizeDelta, sumSizes } from "./media-utils";

export interface ResultRow {
  item: ClientBatchItem;
  blob: Blob | null;
  name: string;
  /** Size of the file(s) this row came from. */
  beforeBytes: number;
}

/** The rows for an output: the engine's own list, or one row for a single file result. */
export function resultRows(out: ClientToolOutput | null, files: File[], merge: boolean): ResultRow[] {
  if (!out) return [];
  if (out.items && out.items.length > 0) {
    return out.items.map((item) => {
      const src = files.find((f) => f.name === item.input);
      return { item, blob: item.blob ?? null, name: item.outputName ?? item.input, beforeBytes: src?.size ?? 0 };
    });
  }
  if (!out.file) return [];
  const blob = out.file.content instanceof Blob ? out.file.content : new Blob([out.file.content], { type: out.file.mime });
  const item: ClientBatchItem = {
    input: files[0]?.name ?? out.file.name,
    status: "ok",
    outputName: out.file.name,
    mime: out.file.mime,
    sizeBytes: blob.size,
    blob,
  };
  return [{ item, blob, name: out.file.name, beforeBytes: merge || files.length !== 1 ? sumSizes(files) : files[0].size }];
}

interface Props {
  t: MediaT;
  tt: (key: string, vars?: Record<string, string | number>) => string;
  output: ClientToolOutput;
  rows: ResultRow[];
  selected: number;
  onSelect: (i: number) => void;
  /** Whether the stage is showing the result right now. */
  viewing: boolean;
  doneSec: string | null;
  outDuration?: number;
}

/** Result list for the media studio with download buttons. */
export function MediaResult({ t, tt, output, rows, selected, onSelect, viewing, doneSec, outDuration }: Props) {
  const ok = rows.filter((r) => r.item.status === "ok" && r.blob);
  const summary = useMemo(() => {
    const j = output.json;
    if (!j || rows.length !== 1) return [] as [string, string][];
    return Object.entries(j)
      .filter(([, v]) => typeof v === "string" || typeof v === "number")
      .map(([k, v]) => [labelOfKey(k), String(v)] as [string, string]);
  }, [output.json, rows.length]);

  const downloadAll = () => {
    if (!output.file) return;
    const blob = output.file.content instanceof Blob ? output.file.content : new Blob([output.file.content], { type: output.file.mime });
    try {
      saveBlobAs(blob, output.file.name);
    } catch {
      /* empty file */
    }
  };

  return (
    <section
      className="space-y-3 rounded-2xl border border-border bg-card p-3 text-foreground"
      data-testid="media-result"
      aria-label={t("result")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
          {t("result")}
          {doneSec && <span className="text-xs font-normal text-muted-foreground">{t("doneIn", { sec: doneSec })}</span>}
        </p>
        {ok.length > 1 && output.file && (
          <AppButton
            type="button"
            size="sm"
            onClick={downloadAll}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            data-testid="download-all"
          >
            <Archive aria-hidden />
            {tt("workspace.downloadAllZip", { count: ok.length })}
          </AppButton>
        )}
      </div>
      <ul className="divide-y divide-border" data-testid="media-result-rows">
        {rows.map((r, i) => {
          const failed = r.item.status === "error" || !r.blob;
          const after = r.blob?.size ?? 0;
          const delta = r.beforeBytes > 0 && after > 0 ? sizeDelta(r.beforeBytes, after) : null;
          return (
            <li
              key={`${r.name}-${i}`}
              className={cn(
                "flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2",
                i === selected && viewing && rows.length > 1 && "rounded-lg bg-accent px-2",
              )}
              data-testid={`media-result-row-${i}`}
            >
              {failed ? (
                <TriangleAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden />
              ) : (
                <span className="h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={r.name}>
                  {r.name}
                </p>
                {failed ? (
                  <p className="break-words text-xs text-warning">
                    {t("failedFile")}: {r.item.error}
                  </p>
                ) : (
                  <p className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums text-muted-foreground" data-testid="before-after">
                    {r.beforeBytes > 0 && (
                      <span>
                        {t("before")} <span className="text-foreground">{formatBytes(r.beforeBytes)}</span>
                      </span>
                    )}
                    {r.beforeBytes > 0 && <span aria-hidden>→</span>}
                    <span>
                      {t("after")} <span className="font-medium text-foreground">{formatBytes(after)}</span>
                    </span>
                    {delta && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-xs font-medium",
                          delta.kind === "smaller"
                            ? "bg-success/15 text-success"
                            : delta.kind === "larger"
                              ? "bg-warning/15 text-warning"
                              : "bg-secondary text-muted-foreground",
                        )}
                      >
                        {delta.kind === "smaller"
                          ? t("saved", { pct: delta.pct })
                          : delta.kind === "larger"
                            ? t("larger", { pct: delta.pct })
                            : t("sameSize")}
                      </span>
                    )}
                    {i === selected && viewing && outDuration ? (
                      <span>
                        {t("outputLength")} <span className="text-foreground">{outDuration.toFixed(1)} s</span>
                      </span>
                    ) : null}
                  </p>
                )}
              </div>
              {!failed && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {r.blob && /\.(mp3|wav|flac|ogg|opus|m4a|m4r|aac|mp4|mov|mkv|webm|m4v|gif)$/i.test(r.name) && (
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onSelect(i)}
                      aria-pressed={i === selected && viewing}
                      className="border-border text-foreground hover:bg-accent aria-pressed:border-primary aria-pressed:bg-selected aria-pressed:text-selected-foreground"
                      data-testid={`media-result-view-${i}`}
                    >
                      <Eye aria-hidden />
                      {t("viewing")}
                    </AppButton>
                  )}
                  <AppButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      try {
                        saveBlobAs(r.blob!, r.name);
                      } catch {
                        /* empty file */
                      }
                    }}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                    data-testid={`media-result-download-${i}`}
                  >
                    <Download aria-hidden />
                    {t("download")}
                  </AppButton>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {summary.length > 0 && (
        <dl className="flex flex-wrap gap-1.5" data-testid="media-result-summary">
          {summary.map(([k, v]) => (
            <div key={k} className="rounded-full bg-secondary px-2.5 py-1 text-xs">
              <dt className="mr-1 inline text-muted-foreground">{k}</dt>
              <dd className="inline font-medium text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
