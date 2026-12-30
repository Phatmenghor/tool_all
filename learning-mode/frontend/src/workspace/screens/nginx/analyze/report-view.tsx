"use client";

/* Draws a ScanReport (verdict, score, findings, tables, charts, commands, notes) and offers JSON / Markdown / CSV export. */
import { localizeCategoryText } from "@/i18n/category-text";
import { AppBadge, AppButton, AppCard, AppCardContent, AppCardHeader, AppCardTitle } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import { firstTableCsv, isScanReport, reportToCsv, reportToMarkdown, type ScanReport, type Severity } from "@/tools/client/nginx/analyze/report-model";
import type { LayoutProps } from "../../../lib/types";
import { ResultPane } from "../../../panels/result-pane";

const TONE: Record<Severity, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-destructive/15 text-destructive",
  medium: "bg-warning/15 text-warning",
  low: "bg-info/15 text-info",
  info: "bg-muted text-muted-foreground",
  pass: "bg-success/15 text-success",
};
const VERDICT: Record<ScanReport["verdict"]["level"], string> = {
  good: "border-success/40 bg-success/10",
  warn: "border-warning/40 bg-warning/10",
  bad: "border-destructive/40 bg-destructive/10",
  info: "border-border bg-muted/40",
};

/** Save text as a file in the browser. */
function download(name: string, mime: string, text: () => string, errorMessage: string) {
  try {
    saveBlobAs(new Blob([text()], { type: mime }), name);
  } catch {
    showToast.error(errorMessage);
  }
}

function Chart({ items, unit }: { items: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-1">
      {items.map((i, k) => (
        <li key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-2 text-xs">
          <span className="truncate" title={i.label}>
            {i.label}
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(i.value / max) * 100}%` }} />
          </span>
          <span className="tabular-nums text-muted-foreground">
            {i.value}
            {unit ? ` ${unit}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The structured result of an analyzer or diagnostic tool. */
export function ScanReportView({ report, slug }: { report: ScanReport; slug: string }) {
  const { t } = useOptionalI18n();
  const csv = report.findings.length ? reportToCsv : report.tables.length ? firstTableCsv : null;
  const downloadError = t("workspace.downloadFailed");
  const summary = Object.entries(report.summary).filter(([, v]) => v !== null && v !== "");
  return (
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]" data-testid="scan-report">
      <div
        className={cn("flex flex-wrap items-center gap-3 rounded-2xl border p-3", VERDICT[report.verdict.level])}
        data-testid="scan-verdict"
      >
        {report.score !== null && report.score !== undefined ? (
          <div
            className="flex size-14 shrink-0 flex-col items-center justify-center rounded-full border bg-background"
            aria-label={t("studio.scan.score")}
          >
            <span className="text-lg font-medium leading-none">{report.grade}</span>
            <span className="text-xs tabular-nums text-muted-foreground">{report.score}/100</span>
          </div>
        ) : null}
        <div className="min-w-0 flex-1 basis-40">
          <p className="font-medium">{report.title}</p>
          <p className="text-muted-foreground">{report.verdict.text}</p>
        </div>
        <div role="group" aria-label={t("workspace.download")} className="flex flex-wrap gap-2">
          <AppButton
            size="sm"
            variant="outline"
            onClick={() => download(`${slug}.json`, "application/json", () => JSON.stringify(report, null, 2), downloadError)}
          >
            {t("studio.scan.exportJson")}
          </AppButton>
          <AppButton
            size="sm"
            variant="outline"
            onClick={() => download(`${slug}.md`, "text/markdown", () => reportToMarkdown(report), downloadError)}
          >
            {t("studio.scan.exportMd")}
          </AppButton>
          {csv ? (
            <AppButton size="sm" variant="outline" onClick={() => download(`${slug}.csv`, "text/csv", () => csv(report), downloadError)}>
              {t("studio.scan.exportCsv")}
            </AppButton>
          ) : null}
        </div>
      </div>

      {summary.length > 0 && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" data-testid="scan-summary">
          {summary.map(([k, v]) => (
            <div key={k} className="rounded-lg border bg-card p-2">
              <dt className="truncate text-xs text-muted-foreground" title={k}>
                {k}
              </dt>
              <dd className="font-medium tabular-nums">
                {String(v)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {report.findings.length > 0 && (
        <section aria-label={t("studio.scan.findings")} className="space-y-2" data-testid="scan-findings">
          <h3 className="font-medium">
            {t("studio.scan.findings")} ({report.findings.length})
          </h3>
          <ul className="space-y-2">
            {report.findings.map((f, k) => (
              <li key={`${f.id}-${k}`} className="rounded-2xl border bg-card p-3" data-testid={`finding-${f.id}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <AppBadge className={cn("border-transparent uppercase", TONE[f.severity])}>{t(`studio.scan.sev.${f.severity}`)}</AppBadge>
                  <span className="font-medium">{f.title}</span>
                  <span className="font-mono text-xs text-muted-foreground">{f.id}</span>
                </div>
                <p className="mt-1 text-muted-foreground">{f.detail}</p>
                {f.evidence ? (
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-border bg-editor p-2 font-mono text-xs">
                    {f.evidence}
                  </pre>
                ) : null}
                {f.fix ? (
                  <p className="mt-2">
                    <span className="font-medium">{t("studio.scan.fix")}:</span> {f.fix}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {report.charts.map((c, k) => (
        <AppCard key={k}>
          <AppCardHeader className="pb-2">
            <AppCardTitle className="text-sm">{c.title}</AppCardTitle>
          </AppCardHeader>
          <AppCardContent>
            <Chart items={c.items} unit={c.unit} />
          </AppCardContent>
        </AppCard>
      ))}

      {report.tables.map((tb, k) => (
        <section key={k} className="space-y-1" data-testid="scan-table">
          <h3 className="font-medium">{localizeCategoryText(t, tb.title)}</h3>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/60">
                <tr>
                  {tb.columns.map((c) => (
                    <th key={c} className="px-2 py-1.5 font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tb.rows.map((row, i) => (
                  <tr key={i} className="border-t">
                    {row.map((cell, j) => (
                      <td key={j} className="max-w-[28rem] px-2 py-1.5 align-top">
                        {cell === null ? "" : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {report.commands.length > 0 && (
        <section className="space-y-2" data-testid="scan-commands">
          <h3 className="font-medium">{t("studio.scan.commands")}</h3>
          {report.commands.map((c, k) => (
            <div key={k} className="rounded-xl border p-2">
              <p className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                <AppBadge soft>{c.os}</AppBadge>
                {c.label}
              </p>
              <pre className="select-all overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-border bg-editor p-2 font-mono text-xs">
                {c.command}
              </pre>
            </div>
          ))}
        </section>
      )}

      {report.notes.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground" data-testid="scan-notes">
          {report.notes.map((n, k) => (
            <li key={k}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Output pane with the shared chrome and the scan report as its report view. */
export function ScanOutput(props: LayoutProps) {
  return (
    <ResultPane
      {...props}
      renderReport={(data) => (isScanReport(data) ? <ScanReportView report={data} slug={props.detail.tool.slug} /> : null)}
    />
  );
}
