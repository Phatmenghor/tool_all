"use client";

import { cn } from "@/lib/utils";

export interface AppSegmentBarProps {
  /** Number of segments (e.g. pages). */
  count: number;
  /** Active segment, 1-based. */
  active: number;
  /** Segments that carry something (e.g. pages with signatures) are lit; value = how many items it holds. */
  marks?: Record<number, number>;
  onSelect: (n: number) => void;
  /** Accessible / tooltip label for a segment. */
  labelFor?: (n: number, marked: number) => string;
  className?: string;
  "data-testid"?: string;
}

/* Segmented step bar: one tappable segment per step. The active one is tall, marked ones are lit. */
export function AppSegmentBar({ count, active, marks = {}, onSelect, labelFor, className, ...aria }: AppSegmentBarProps) {
  return (
    <div
      className={cn("flex items-center gap-1 rounded-xl bg-muted p-1 coarse:overflow-x-auto", className)}
      role="tablist"
      onKeyDown={(e) => {
        const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
        const at = tabs.indexOf(document.activeElement as HTMLElement);
        if (at < 0) return;
        const next =
          e.key === "ArrowRight" || e.key === "ArrowDown"
            ? Math.min(at + 1, tabs.length - 1)
            : e.key === "ArrowLeft" || e.key === "ArrowUp"
              ? Math.max(at - 1, 0)
              : e.key === "Home"
                ? 0
                : e.key === "End"
                  ? tabs.length - 1
                  : -1;
        if (next < 0) return;
        e.preventDefault();
        tabs[next].focus();
      }}
      data-testid={aria["data-testid"]}
    >
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
        const marked = marks[n] ?? 0;
        const label = labelFor?.(n, marked) ?? `Step ${n}`;
        return (
          <button
            key={n}
            type="button"
            role="tab"
            aria-selected={n === active}
            aria-label={label}
            title={label}
            onClick={() => onSelect(n)}
            className={cn(
              "min-w-1 flex-1 rounded-lg transition-colors coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]",
              n === active ? "h-6 bg-primary shadow-sm" : "h-4",
              n !== active && (marked > 0 ? "bg-primary/85 hover:bg-primary" : "bg-input hover:bg-muted-foreground"),
            )}
          />
        );
      })}
    </div>
  );
}
