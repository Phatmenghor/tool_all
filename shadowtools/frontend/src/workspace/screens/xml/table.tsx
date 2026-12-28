"use client";

/* Shows the exact record values produced by an XML table conversion with bounded preview rendering. */
import { AppSimpleTable } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { LayoutProps } from "../../lib/types";
import { XmlResultPane } from "./panels";

const MAX_PREVIEW_ROWS = 200;

/** Table preview for XML to CSV and XML to Excel (defaults to table preview for binary Excel results). */
export function XmlTableOutput(props: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const result = props.runner.output;
  const value = result?.meta?.rows ?? result?.json?.rows;
  const rows = Array.isArray(value) ? (value as string[][]) : [];
  const [head = [], ...body] = rows;
  const label = t("xmlTools.rows");
  const visible = body.slice(0, MAX_PREVIEW_ROWS);
  const truncated = body.length > MAX_PREVIEW_ROWS;

  return (
    <XmlResultPane
      {...props}
      defaultView={props.detail.tool.slug === "xml-to-excel" && head.length ? "xml-table" : undefined}
      extraViews={
        head.length
          ? [
              {
                id: "xml-table",
                label,
                render: () => (
                  <div className="h-full min-w-0 overflow-auto p-3">
                    <AppSimpleTable
                      compact
                      striped
                      stickyHeader
                      className="rounded-lg border border-border"
                      headClassName="bg-muted"
                      ariaLabel={label}
                      columns={head.map((name, index) => ({
                        key: String(index),
                        header: name,
                        render: (row: string[]) => row[index],
                      }))}
                      rows={visible}
                      footer={
                        truncated ? (
                          <p className="border-t border-border p-2 text-xs text-muted-foreground tabular-nums">
                            {kh
                              ? `បង្ហាញ ${MAX_PREVIEW_ROWS} ជួរដេកដំបូងក្នុងចំណោម ${body.length} ជួរដេក។`
                              : `Showing first ${MAX_PREVIEW_ROWS} of ${body.length} rows.`}
                          </p>
                        ) : undefined
                      }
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
