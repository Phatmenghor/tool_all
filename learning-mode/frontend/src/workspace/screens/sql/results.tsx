"use client";

/* SQL-specific output views (tabular query results, SVG ER diagrams, unified diffs) on the shared ResultPane. */
import type { ComponentProps } from "react";
import { AppButton, AppDiffViewer, AppImage, AppSimpleTable } from "@/components/custom";
import { parseUnifiedDiff } from "@/components/custom/app-diff-viewer";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

export function SqlResultPane(props: ComponentProps<typeof ResultPane>) {
  const shape = props.runner.output?.file?.mime === "application/json" ? { ...props.shape, outputLanguage: "json" as const } : props.shape;
  return <ResultPane {...props} shape={shape} />;
}

/** Renders SQL query result rows in a typed AppSimpleTable alongside any compatibility notice. */
export function SqlTableOutput(props: LayoutProps) {
  const { locale, t } = useOptionalI18n();
  const kh = locale === "kh";
  const data = props.runner.output?.json as Record<string, unknown> | undefined;
  const rows = Array.isArray(data?.rows) ? (data.rows as Record<string, unknown>[]) : null;
  const cols = Array.isArray(data?.columns) ? (data.columns as string[]) : rows?.[0] ? Object.keys(rows[0]) : [];

  return (
    <SqlResultPane
      {...props}
      defaultView={rows ? "sql-table" : undefined}
      extraViews={
        rows
          ? [
              {
                id: "sql-table",
                label: t("sqlTools.views.table"),
                render: () => (
                  <div className="min-w-0 space-y-3 p-3">
                    {typeof data?.compatibilityBanner === "string" && (
                      <p className="text-sm text-muted-foreground">
                        {kh ? "របៀបឆបគ្នា MySQL · ដំណើរការក្នុង SQLite" : "MySQL compatibility mode · Executed in SQLite"}
                      </p>
                    )}
                    {data?.truncated === true && (
                      <p className="text-sm text-muted-foreground">
                        {kh ? `បង្ហាញតែ ${rows.length} ជួរដេកដំបូង។` : `Showing only the first ${rows.length} rows.`}
                      </p>
                    )}
                    {cols.length > 0 && (
                      <AppSimpleTable
                        compact
                        striped
                        ariaLabel={t("sqlTools.views.table")}
                        columns={cols.map((col, index) => ({
                          key: String(index),
                          header: col,
                          render: (row: Record<string, unknown>) => {
                            if (!Object.hasOwn(row, col)) return "";
                            const value = row[col];
                            if (value === null) return <span className="text-muted-foreground">NULL</span>;
                            return typeof value === "string" ? value : JSON.stringify(value);
                          },
                        }))}
                        rows={rows}
                      />
                    )}
                    {rows.length === 0 && (
                      <p className="text-sm text-muted-foreground">{kh ? "គ្មានជួរដេកត្រូវបានបង្ហាញ។" : "No rows returned."}</p>
                    )}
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

  const svgDataUri = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;

  return (
    <SqlResultPane
      {...props}
      defaultView={svgDataUri ? "er-svg" : undefined}
      extraViews={
        svg && svgDataUri
          ? [
              {
                id: "er-svg",
                label: t("sqlTools.views.erDiagram"),
                render: () => (
                  <div className="min-w-0 space-y-3 p-4">
                    <div className="flex justify-end">
                      <AppButton
                        size="sm"
                        variant="outline"
                        onClick={() => saveBlobAs(new Blob([svg], { type: "image/svg+xml" }), "er-diagram.svg")}
                      >
                        {t("sqlTools.views.downloadSvg")}
                      </AppButton>
                    </div>
                    <div
                      role="region"
                      aria-label={t("sqlTools.views.erDiagram")}
                      tabIndex={0}
                      className="overflow-auto rounded-lg border border-border"
                    >
                      <AppImage local src={svgDataUri} alt={t("sqlTools.views.erDiagram")} className="h-auto max-w-none" />
                    </div>
                  </div>
                ),
              },
              ...(mermaid
                ? [
                    {
                      id: "er-mermaid",
                      label: t("sqlTools.views.mermaid"),
                      render: () => (
                        <pre
                          tabIndex={0}
                          aria-label={t("sqlTools.views.mermaid")}
                          className="max-w-full overflow-auto p-4 font-mono text-xs"
                        >
                          {mermaid}
                        </pre>
                      ),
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
  const { t, locale } = useOptionalI18n();
  const data = props.runner.output?.json as Record<string, unknown> | undefined;
  const diffText = typeof data?.diff === "string" ? data.diff : typeof data?.textDiff === "string" ? data.textDiff : null;

  return (
    <SqlResultPane
      {...props}
      defaultView={diffText !== null && props.detail.tool.slug === "sql-diff-checker" ? "sql-diff" : undefined}
      extraViews={
        diffText !== null
          ? [
              {
                id: "sql-diff",
                label: t("sqlTools.views.diff"),
                render: () => (
                  <div className="p-3">
                    <AppDiffViewer
                      diff={parseUnifiedDiff(diffText)}
                      identicalMessage={locale === "kh" ? "អត្ថបទ SQL ទាំងពីរដូចគ្នា។" : "Both SQL texts match."}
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

type ReferenceMatch = { term: string; description: string; example: string; compatibility: string };

export function SqlReferenceOutput(props: LayoutProps) {
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  const data = props.runner.output?.json as { matches?: ReferenceMatch[] } | undefined;
  const matches = data?.matches;
  const label = kh ? "ឯកសារយោង" : "Reference";

  return (
    <SqlResultPane
      {...props}
      defaultView="sql-reference"
      extraViews={
        matches
          ? [
              {
                id: "sql-reference",
                label,
                render: () =>
                  matches.length ? (
                    <ul className="min-w-0 divide-y divide-border">
                      {matches.map(({ term, description, example, compatibility }) => (
                        <li key={term} className="min-w-0 space-y-2 p-3 [overflow-wrap:anywhere]">
                          <h3 className="text-sm font-medium">{term}</h3>
                          <p className="text-sm">{description}</p>
                          {example && (
                            <pre
                              aria-label={term}
                              tabIndex={0}
                              className="max-w-full overflow-auto rounded-lg border border-border bg-editor p-3 font-mono text-xs"
                            >
                              {example}
                            </pre>
                          )}
                          {compatibility && <p className="text-xs text-muted-foreground">{compatibility}</p>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="p-3 text-sm text-muted-foreground">
                      {kh ? "រកមិនឃើញធាតុដែលត្រូវនឹងពាក្យស្វែងរក។" : "No matching reference entries."}
                    </p>
                  ),
              },
            ]
          : []
      }
    />
  );
}
