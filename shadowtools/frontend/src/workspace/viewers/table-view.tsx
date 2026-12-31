"use client";

/* A table for results that are a list of records. Sticky header, sortable columns, first 500 rows. */
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { TableData } from "../lib/json-views";
import { AppButton, AppTable, AppTableBody, AppTableCell, AppTableHead, AppTableHeaderCell, AppTableRow } from "@/components/custom";

/** Sortable table view of tabular results. */
export function TableView({ data, className }: { data: TableData; className?: string }) {
  const { t } = useOptionalI18n();
  const [sort, setSort] = useState<{ col: string; dir: 1 | -1 } | null>(null);
  const rows = useMemo(() => {
    if (!sort) return data.rows;
    const num = data.rows.every((r) => r[sort.col] === "" || !Number.isNaN(Number(r[sort.col])));
    return [...data.rows].sort((a, b) => {
      const x = a[sort.col];
      const y = b[sort.col];
      return (num ? Number(x) - Number(y) : x.localeCompare(y)) * sort.dir;
    });
  }, [data.rows, sort]);

  return (
    <div className={cn("h-full overflow-auto bg-background", className)} data-testid="table-view">
      <AppTable className="w-max min-w-full border-separate border-spacing-0 text-left text-[13px]">
        <AppTableHead>
          <AppTableRow>
            <AppTableHeaderCell
              scope="col"
              className="sticky top-0 z-[1] border-b bg-muted px-3 py-2 text-xs font-medium text-muted-foreground"
            >
              #
            </AppTableHeaderCell>
            {data.columns.map((c) => (
              <AppTableHeaderCell
                key={c}
                scope="col"
                aria-sort={sort?.col === c ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                className="sticky top-0 z-[1] border-b bg-muted p-0"
              >
                <AppButton
                  bare
                  type="button"
                  onClick={() => setSort((s) => (s?.col === c ? (s.dir === 1 ? { col: c, dir: -1 } : null) : { col: c, dir: 1 }))}
                  className="flex w-full items-center gap-1 px-3 py-2 text-left text-xs font-medium hover:bg-muted-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                >
                  {c}
                  {sort?.col === c &&
                    (sort.dir === 1 ? (
                      <ArrowUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ArrowDown className="h-3 w-3" aria-hidden="true" />
                    ))}
                </AppButton>
              </AppTableHeaderCell>
            ))}
          </AppTableRow>
        </AppTableHead>
        <AppTableBody>
          {rows.map((r, i) => (
            <AppTableRow key={i} className="odd:bg-muted/20 hover:bg-muted/50">
              <AppTableCell className="border-b border-border/40 px-3 py-1.5 tabular-nums text-muted-foreground">{i + 1}</AppTableCell>
              {data.columns.map((c) => (
                <AppTableCell key={c} className="max-w-[28rem] truncate border-b border-border/40 px-3 py-1.5" title={r[c]}>
                  {r[c]}
                </AppTableCell>
              ))}
            </AppTableRow>
          ))}
        </AppTableBody>
      </AppTable>
      {data.truncated && (
        <p className="p-3 text-xs text-muted-foreground">
          {t("toolAssist.showingFirstRows", { max: data.rows.length, total: `${data.rows.length}+` })}
        </p>
      )}
    </div>
  );
}
