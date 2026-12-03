"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2 } from "lucide-react";
import { AppButton } from "@/components/custom";
import { formatBytes } from "@/components/tools/file-dropzone";
import { useOptionalI18n } from "@/context/i18n-provider";
import { JobResponse } from "@/types/catalog";
import { axiosClient } from "@/utils/axios";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

const META_LABELS: Record<string, string> = {
  pages: "Pages", rotated: "Pages rotated", removed: "Pages removed", sizeBefore: "Size before", sizeAfter: "Size after", savedPercent: "Saved (%)",
  tables: "Tables found", slides: "Slides", files: "Files in ZIP", edit: "Edit", page: "Page", encryption: "Encryption",
};

function metaRows(metaJson?: string | null): [string, string][] {
  if (!metaJson) return [];
  try {
    const m = JSON.parse(metaJson) as Record<string, unknown>;
    return Object.entries(m).filter(([k, v]) => v !== null && v !== undefined && k !== "note").map(([k, v]) => [META_LABELS[k] ?? k, typeof v === "number" && k.startsWith("size") ? formatBytes(v) : String(v)]);
  } catch {
    return [];
  }
}

const noteOf = (metaJson?: string | null) => {
  try { return metaJson ? ((JSON.parse(metaJson) as { note?: string }).note ?? null) : null; } catch { return null; }
};

function KeyValueReport({ data }: { data: Record<string, unknown> }) {
  if ("result" in data && typeof data.result === "string") {
    const meta = Object.entries(data).filter(([k, v]) => k !== "result" && k !== "structured" && v !== null && v !== undefined);
    return (
      <div className="space-y-3">
        {meta.length > 0 && (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
            {meta.map(([k, v]) => (
              <div key={k}><dt className="inline font-medium">{k}: </dt><dd className="inline">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd></div>
            ))}
          </dl>
        )}
        <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl border bg-background p-4 text-sm leading-relaxed">
          {data.result}
        </pre>
      </div>
    );
  }
  const rows = Object.entries(data).filter(([, v]) => v !== null && v !== undefined);
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b py-1.5">
          <dt className="text-muted-foreground">{k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())}</dt>
          <dd className="max-w-[60%] break-words text-right font-medium">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

interface Change { type: string; before: string[]; after: string[] }
interface Comparison { pagesA: number; pagesB: number; pagesWithChanges: number; linesAdded: number; linesRemoved: number; identicalText: boolean; warnings: string[]; pages: { page: number; changes: Change[] }[] }

function ComparisonReport({ d }: { d: Comparison }) {
  return (
    <div className="space-y-4 text-sm">
      <p className="font-medium">{d.identicalText ? "The text of both PDFs is identical." : `${d.pagesWithChanges} page(s) differ · ${d.linesAdded} line(s) added · ${d.linesRemoved} removed`}</p>
      <p className="text-muted-foreground">Original: {d.pagesA} pages · Revised: {d.pagesB} pages</p>
      {d.warnings.map((w) => <p key={w} className="rounded bg-amber-500/10 p-2 text-amber-700 dark:text-amber-300">{w}</p>)}
      {d.pages.map((p) => (
        <section key={p.page} aria-label={`Page ${p.page} changes`} className="rounded-lg border">
          <h4 className="border-b bg-muted/50 px-3 py-1.5 font-semibold">Page {p.page}</h4>
          <ul className="divide-y">
            {p.changes.map((c, i) => (
              <li key={i} className="space-y-1 p-3">
                {c.before.map((l, k) => <p key={`b${k}`} className="rounded bg-red-500/10 px-2 py-0.5 text-red-700 dark:text-red-300"><span aria-hidden="true">− </span><span className="sr-only">Removed: </span>{l}</p>)}
                {c.after.map((l, k) => <p key={`a${k}`} className="rounded bg-green-50 px-2 py-0.5 text-green-700 dark:text-green-400"><span aria-hidden="true">+ </span><span className="sr-only">Added: </span>{l}</p>)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function ResultPanel({ result, isJson }: { result: JobResponse; isJson: boolean }) {
  const { t } = useOptionalI18n();
  const [json, setJson] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(isJson);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const url = result.downloadUrl ? `${API}${result.downloadUrl}` : null;

  useEffect(() => {
    if (!isJson || !result.downloadUrl) return;
    let cancelled = false;
    axiosClient
      .get<Record<string, unknown>>(result.downloadUrl)
      .then((res) => !cancelled && setJson(res.data))
      .catch(() => !cancelled && setJsonError("The report could not be loaded."))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [isJson, result.downloadUrl]);

  const rows = metaRows(result.metaJson);
  const note = noteOf(result.metaJson);

  return (
    <section aria-live="polite" aria-label="Result" className="space-y-4 rounded-xl border border-success/30 bg-success/10 p-5">
      <div className="flex items-center gap-2 font-semibold text-success">
        <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> {result.durationMs ? t("workspace.doneIn", { sec: (result.durationMs / 1000).toFixed(1) }) : t("workspace.done")}
      </div>
      {rows.length > 0 && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {rows.map(([k, v]) => <div key={k}><dt className="inline text-muted-foreground">{k}: </dt><dd className="inline font-medium">{v}</dd></div>)}
        </dl>
      )}
      {note && <p className="text-sm text-muted-foreground">{note}</p>}

      {isJson ? (
        loading ? <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> {t("workspace.loadingReport")}</p>
        : jsonError ? <p className="text-sm text-destructive">{jsonError}</p>
        : json && "pagesA" in json ? <ComparisonReport d={json as unknown as Comparison} />
        : json ? <KeyValueReport data={json} /> : null
      ) : null}

      {url && (
        <div className="flex flex-wrap items-center gap-3">
          <AppButton asChild size="lg" className="gap-2">
            <a href={url} download={result.filename ?? undefined}><Download className="h-4 w-4" /> {isJson ? t("workspace.downloadJson") : t("workspace.downloadResult", { name: result.filename ?? "result" })}</a>
          </AppButton>
          {result.sizeBytes ? <span className="text-sm text-muted-foreground">{formatBytes(result.sizeBytes)}</span> : null}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("workspace.privacyDeleteNote")}</p>
    </section>
  );
}
