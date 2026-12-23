"use client";

/* Shows the exact record values produced by an XML table conversion. */
import { AppSimpleTable } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

export function XmlTableOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const result = props.runner.output;
  const value = result?.meta?.rows ?? result?.json?.rows;
  const rows = Array.isArray(value) ? (value as string[][]) : [];
  const [head = [], ...body] = rows;
  const label = t("xmlTools.rows");
  return (
    <ResultPane
      {...props}
      extraViews={
        head.length
          ? [
              {
                id: "xml-table",
                label,
                render: () => (
                  <AppSimpleTable
                    compact
                    ariaLabel={label}
                    columns={head.map((name, index) => ({ key: String(index), header: name, render: (row: string[]) => row[index] }))}
                    rows={body}
                  />
                ),
              },
            ]
          : []
      }
    />
  );
}
