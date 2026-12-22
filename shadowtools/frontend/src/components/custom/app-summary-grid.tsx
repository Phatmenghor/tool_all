"use client";

/** App summary grid component (custom area). */
import { cn } from "@/lib/utils";

export interface SummaryChip {
  label: string;
  count?: string;
}

export interface SummaryRow {
  key: string;
  label: string;
  value: string;
  kind?: "stat" | "prose" | "list" | "chips";
  fullWidth?: boolean;
  items?: string[];
  chips?: SummaryChip[];
}

export interface AppSummaryGridProps {
  rows: SummaryRow[];
  className?: string;
  "data-testid"?: string;
}

/** Single-card responsive summary layout: 2-per-row stats on md+ with full-width blocks/lists and 1-per-row on mobile. */
export function AppSummaryGrid({
  rows,
  className,
  "data-testid": testId = "ts-readable-list",
}: AppSummaryGridProps) {
  const isBlockRow = (row: SummaryRow) =>
    Boolean((row.kind === "chips" && row.chips) || (row.kind === "list" && row.items) || row.kind === "prose" || row.fullWidth);

  let col = 0;
  let visualRow = 0;
  const cells = rows.map((row, i) => {
    const isBlock = isBlockRow(row);
    const nextRow = rows[i + 1];
    let spanFull = false;
    let isLeftPaired = false;

    if (isBlock) {
      if (col === 1) {
        visualRow++;
        col = 0;
      }
      spanFull = true;
      const vr = visualRow;
      visualRow++;
      col = 0;
      return { row, isBlock, spanFull, isLeftPaired, visualRow: vr };
    }

    if (col === 0) {
      if (!nextRow || isBlockRow(nextRow)) {
        spanFull = true;
        const vr = visualRow;
        visualRow++;
        col = 0;
        return { row, isBlock, spanFull, isLeftPaired, visualRow: vr };
      }
      isLeftPaired = true;
      col = 1;
      return { row, isBlock, spanFull, isLeftPaired, visualRow };
    }

    const vr = visualRow;
    visualRow++;
    col = 0;
    return { row, isBlock, spanFull, isLeftPaired, visualRow: vr };
  });

  const lastVisualRow = cells.length > 0 ? cells[cells.length - 1].visualRow : 0;

  return (
    <dl
      data-testid={testId}
      className={cn(
        "grid grid-cols-1 overflow-hidden rounded-xl border border-border/60 bg-background/80 md:grid-cols-2",
        className,
      )}
    >
      {cells.map(({ row, isBlock, spanFull, isLeftPaired, visualRow: vr }) => {
        const isLastVisualRow = vr === lastVisualRow;
        return (
          <div
            key={row.key}
            className={cn(
              "min-w-0 border-b border-border/50 px-4 last:border-b-0",
              isBlock ? "py-3" : "py-2.5",
              spanFull && "md:col-span-2",
              isLeftPaired && "md:border-r md:border-border/50",
              isLastVisualRow && "md:border-b-0",
            )}
          >
            {row.kind === "chips" && row.chips ? (
              <div>
                <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                <dd className="mt-2 flex flex-wrap gap-1.5">
                  {row.chips.map((c, idx) => (
                    <span
                      key={`${c.label}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-muted/35 px-2.5 py-1 text-xs font-medium text-foreground"
                    >
                      <span className="select-all">{c.label}</span>
                      {c.count !== undefined && (
                        <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                          {c.count}
                        </span>
                      )}
                    </span>
                  ))}
                </dd>
              </div>
            ) : row.kind === "list" && row.items ? (
              <div>
                <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                <dd className="mt-2">
                  <ol className="divide-y divide-border/30">
                    {row.items.map((item, idx) => (
                      <li
                        key={`${idx}-${item.slice(0, 24)}`}
                        className="flex items-baseline gap-2.5 py-1.5 first:pt-0 last:pb-0"
                      >
                        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                          {idx + 1}.
                        </span>
                        <span className="select-all min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-foreground">
                          {item}
                        </span>
                      </li>
                    ))}
                  </ol>
                </dd>
              </div>
            ) : row.kind === "prose" ? (
              <div className="space-y-1">
                <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                <dd className="select-all whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-foreground">
                  {row.value}
                </dd>
              </div>
            ) : (
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                <dd className="select-all whitespace-pre-wrap break-words font-mono text-sm font-semibold text-foreground sm:text-right">
                  {row.value}
                </dd>
              </div>
            )}
          </div>
        );
      })}
    </dl>
  );
}
