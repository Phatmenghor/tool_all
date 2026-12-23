"use client";

import { cn } from "@/lib/utils";

export interface AppPresetChipsProps {
  /** Quick values to offer. */
  presets: { value: number; label?: string }[];
  /** The value in the box now, so the matching chip lights up. */
  current?: string | number;
  onPick: (value: number) => void;
  disabled?: boolean;
  /** Text read out for each chip, e.g. "Use 16". */
  labelFor?: (value: number) => string;
  className?: string;
}

/* Small one-tap shortcuts under a number box (length 8 · 16 · 32). The box stays free to type any value. */
export function AppPresetChips({ presets, current, onPick, disabled = false, labelFor, className }: AppPresetChipsProps) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)} role="group" aria-label="Quick values" data-testid="preset-chips">
      {presets.map((p) => {
        const active = current !== undefined && current !== "" && Number(current) === p.value;
        return (
          <button
            key={p.value}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            aria-label={labelFor?.(p.value) ?? `Use ${p.label ?? p.value}`}
            data-testid={`preset-${p.value}`}
            onClick={() => onPick(p.value)}
            className={cn(
              "h-7 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50",
              active
                ? "border-primary/60 bg-primary/15 text-foreground"
                : "border-[var(--border-subtle-hex)] text-muted-foreground hover:border-border hover:bg-[var(--bg-surface-hover)] hover:text-foreground",
            )}
          >
            {p.label ?? p.value}
          </button>
        );
      })}
    </div>
  );
}
