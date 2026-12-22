"use client";

/** Single row grid component (tools area). */
import { useEffect, useRef, useState, type Key, type ReactNode, type RefObject } from "react";
import { AppButton } from "@/components/custom";
import { cn } from "@/lib/utils";

const DEFAULT_ROW_CAPACITY = 6;
const DEFAULT_PAGE_STEP = 24;

export function calcSingleRowCapacity(width: number, minItemWidth = 96, gap = 10, minCols = 3, maxCols = 8): number {
  if (!Number.isFinite(width) || width <= 0) return DEFAULT_ROW_CAPACITY;
  return Math.max(minCols, Math.min(maxCols, Math.floor((width + gap) / (minItemWidth + gap))));
}

/** Measures the container via ResizeObserver to compute how many cards fit cleanly on a single row. */
export function useSingleRowCapacity(
  ref: RefObject<HTMLElement | null>,
  {
    minItemWidth = 96,
    gap = 10,
    minCols = 3,
    maxCols = 8,
    watch,
  }: { minItemWidth?: number; gap?: number; minCols?: number; maxCols?: number; watch?: unknown } = {},
): number {
  const [capacity, setCapacity] = useState(DEFAULT_ROW_CAPACITY);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => setCapacity(calcSingleRowCapacity(el.clientWidth, minItemWidth, gap, minCols, maxCols));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, minItemWidth, gap, minCols, maxCols, watch]);
  return capacity;
}

export interface SingleRowOverflowGridProps<T> {
  items: readonly T[];
  renderItem: (item: T, index: number) => ReactNode;
  keyOf?: (item: T, index: number) => Key;
  /** Singular noun used in overflow status copy (e.g., "page", "item"). */
  itemNoun?: string;
  pageStep?: number;
  minItemWidth?: number;
  gap?: number;
  disabled?: boolean;
  role?: string;
  ariaLabel?: string;
  moreTestId?: string;
  collapseTestId?: string;
  overflowAspect?: string;
  overflowLabel?: string;
  resetKey?: unknown;
}

/**
 * Displays items on one single horizontal row, reserving the last slot as a "..." overflow card
 * whenever items exceed the container width, and expanding to paginated rows on demand.
 */
export function SingleRowOverflowGrid<T>({
  items,
  renderItem,
  keyOf,
  itemNoun = "page",
  pageStep = DEFAULT_PAGE_STEP,
  minItemWidth = 96,
  gap = 10,
  disabled,
  role,
  ariaLabel,
  moreTestId = "page-picker-more",
  collapseTestId = "page-picker-collapse",
  overflowAspect = "1 / 1.414",
  overflowLabel = "Show all",
  resetKey,
}: SingleRowOverflowGridProps<T>) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rowCapacity = useSingleRowCapacity(wrapRef, { minItemWidth, gap, watch: items.length });
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(pageStep);

  useEffect(() => {
    setLimit(pageStep);
  }, [resetKey, pageStep]);

  const totalCount = items.length;
  const hasOverflow = totalCount > rowCapacity;
  const visibleLimit = expanded ? Math.min(totalCount, limit) : hasOverflow ? Math.max(1, rowCapacity - 1) : totalCount;
  const hiddenCount = Math.max(0, totalCount - visibleLimit);
  const visibleItems = items.slice(0, visibleLimit);
  const plural = hiddenCount === 1 ? itemNoun : `${itemNoun}s`;

  return (
    <div className="space-y-2.5" ref={wrapRef}>
      <div
        className={cn(
          "grid gap-2.5",
          expanded && "grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8",
        )}
        style={expanded ? undefined : { gridTemplateColumns: `repeat(${rowCapacity}, minmax(0, 120px))` }}
        role={role}
        aria-label={ariaLabel}
      >
        {visibleItems.map((item, idx) => (
          <div key={keyOf ? keyOf(item, idx) : idx} className="min-w-0">
            {renderItem(item, idx)}
          </div>
        ))}

        {!expanded && hasOverflow && (
          <button
            type="button"
            disabled={disabled}
            data-testid={moreTestId}
            aria-label={`Show all ${totalCount} ${itemNoun}s`}
            onClick={() => setExpanded(true)}
            className="flex flex-col justify-between space-y-1 rounded-xl border border-dashed border-primary/50 bg-primary/5 p-1.5 text-center transition hover:border-primary hover:bg-primary/10"
          >
            <div
              className="flex w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-primary/30 bg-background/80 px-1"
              style={{ aspectRatio: overflowAspect }}
            >
              <span className="text-2xl font-bold leading-none text-primary">…</span>
              <span className="text-[11px] font-semibold text-foreground">+{hiddenCount} more</span>
            </div>
            <span className="block text-[11px] font-medium text-primary">{overflowLabel}</span>
          </button>
        )}
      </div>

      {expanded && (hasOverflow || hiddenCount > 0) && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border/70 px-3 py-2 text-xs text-muted-foreground"
          data-testid={hiddenCount > 0 ? moreTestId : collapseTestId}
        >
          {hiddenCount > 0 ? (
            <span className="flex items-center gap-2">
              <span className="text-base font-bold leading-none">…</span>
              <span>{hiddenCount} more {plural} not shown</span>
            </span>
          ) : (
            <span>Showing all {totalCount} {itemNoun}{totalCount === 1 ? "" : "s"}</span>
          )}
          <div className="flex items-center gap-2">
            {hiddenCount > 0 && (
              <AppButton type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setLimit((l) => l + pageStep)}>
                Show {Math.min(pageStep, hiddenCount)} more
              </AppButton>
            )}
            {hasOverflow && (
              <AppButton type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => setExpanded(false)}>
                Show 1 line
              </AppButton>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
