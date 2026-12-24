"use client";

/* SQL-specific output views (tabular query results, SVG ER diagrams, unified diffs) on the shared ResultPane. */
import { AppAlert, AppButton, AppDiffViewer, AppImage, AppSimpleTable } from "@/components/custom";
import { parseUnifiedDiff } from "@/components/custom/app-diff-viewer";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

/** Renders SQL query result rows in a typed AppSimpleTable alongside any compatibility notice. */
export function SqlTableOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const data = props.runner.output?.json as Record<string, unknown> | undefined;
  const rows = Array.isArray(data?.rows) ? (data.rows as Record<string, unknown>[]) : null;
  const cols = Array.isArray(data?.columns) ? (data.columns as string[]) : rows?.[0] ? Object.keys(rows[0]) : [];
  const banner = typeof data?.compatibilityBanner === "string" ? data.compatibilityBanner : null;

  return (
    <ResultPane
      {...props}
      defaultView={rows && cols.length ? "sql-table" : undefined}
      extraViews={
        rows && cols.length
          ? [
              {
                id: "sql-table",
                label: t("sqlTools.views.table"),
                render: () => (
                  <div className="space-y-3 p-3">
                    {banner && <AppAlert look="soft">{banner}</AppAlert>}
                    <AppSimpleTable
                      compact
                      striped
                      ariaLabel={t("sqlTools.views.table")}
                      columns={cols.map((col) => ({
                        key: col,
                        header: col,
                        render: (row: Record<string, unknown>) => (row[col] === null || row[col] === undefined ? "NULL" : String(row[col])),
                      }))}
                      rows={rows}
                    />
                  </div>
                ),
              },
            ]
          : []
      }
    />
  );
}

/** Renders the generated SVG ER diagram and Mermaid source with SVG download. */
export function SqlErDiagramOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const data = props.runner.output?.json as Record<string, unknown> | undefined;
  const svg = typeof data?.svg === "string" ? data.svg : null;
  const mermaid = typeof data?.mermaid === "string" ? data.mermaid : null;

  const downloadSvg = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "er-diagram.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  const svgDataUri = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;

  return (
    <ResultPane
      {...props}
      defaultView={svgDataUri ? "er-svg" : undefined}
      extraViews={
        svgDataUri
          ? [
              {
                id: "er-svg",
                label: t("sqlTools.views.erDiagram"),
                render: () => (
                  <div className="space-y-3 p-4">
                    <div className="flex justify-end">
                      <AppButton size="sm" variant="outline" onClick={downloadSvg}>
                        {t("sqlTools.views.downloadSvg")}
                      </AppButton>
                    </div>
                    <div className="overflow-auto rounded-lg border border-border bg-white p-3">
                      <AppImage local src={svgDataUri} alt={t("sqlTools.views.erDiagram")} className="h-auto max-w-full" />
                    </div>
                  </div>
                ),
              },
              ...(mermaid
                ? [
                    {
                      id: "er-mermaid",
                      label: t("sqlTools.views.mermaid"),
                      render: () => <pre className="overflow-auto p-4 font-mono text-xs">{mermaid}</pre>,
                    },
                  ]
                : []),
            ]
          : []
      }
    />
  );
}

/** Renders unified SQL diffs using the shared AppDiffViewer. */
export function SqlDiffOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const data = props.runner.output?.json as Record<string, unknown> | undefined;
  const diffText = typeof data?.diff === "string" ? data.diff : typeof data?.textDiff === "string" ? data.textDiff : null;

  return (
    <ResultPane
      {...props}
      defaultView={diffText ? "sql-diff" : undefined}
      extraViews={
        diffText
          ? [
              {
                id: "sql-diff",
                label: t("sqlTools.views.diff"),
                render: () => (
                  <div className="p-3">
                    <AppDiffViewer diff={parseUnifiedDiff(diffText)} />
                  </div>
                ),
              },
            ]
          : []
      }
    />
  );
}
