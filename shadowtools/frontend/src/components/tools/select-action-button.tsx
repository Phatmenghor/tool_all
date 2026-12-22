"use client";

/** Select action button component (tools area). */
import * as React from "react";

import { AppButton } from "@/components/custom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface SelectActionOption {
  value: string;
  label: string;
  /** Short label shown inside the compact trigger on small screens (defaults to `label`). */
  shortLabel?: string;
}

export interface SelectActionButtonProps {
  options: SelectActionOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible label for the format selector. */
  selectLabel: string;
  /** Visible / accessible label of the action button (e.g. "Copy", "Download"). */
  actionLabel: string;
  icon: React.ReactNode;
  onAction: () => void;
  variant?: "default" | "soft" | "outline" | "secondary" | "ghost";
  loading?: boolean;
  loadingText?: string;
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
}

/**
 * Segmented "pick a format, then act" control: [Format ▾ | ⧉ Copy].
 * Replaces rows of single-purpose buttons (Copy JSON / Copy CSV / Copy Markdown / CSV / JSON ...)
 * with one compact, iOS-like control that stays on a single row on every screen size.
 */
export function SelectActionButton({
  options,
  value,
  onValueChange,
  selectLabel,
  actionLabel,
  icon,
  onAction,
  variant = "outline",
  loading = false,
  loadingText,
  disabled = false,
  className,
  "data-testid": testId,
}: SelectActionButtonProps) {
  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div
      className={cn(
        "inline-flex h-8 shrink-0 items-stretch overflow-hidden rounded-lg border border-border/80 bg-background/70 shadow-2xs",
        className,
      )}
      data-testid={testId}
    >
      <Select value={current?.value} onValueChange={onValueChange} disabled={disabled || loading}>
        <SelectTrigger
          aria-label={selectLabel}
          title={selectLabel}
          className="h-full w-auto min-w-0 gap-1 rounded-none border-0 bg-transparent px-2 text-xs font-medium shadow-none hover:bg-muted/60 focus:ring-0 focus:ring-offset-0 sm:px-2.5 [&>svg]:h-3.5 [&>svg]:w-3.5"
        >
          <SelectValue>
            <span className="sm:hidden">{current?.shortLabel ?? current?.label}</span>
            <span className="hidden sm:inline">{current?.label}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="end" className="rounded-xl">
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} className="rounded-lg text-xs">
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="w-px self-stretch bg-border/80" aria-hidden="true" />
      <AppButton
        type="button"
        variant={variant}
        size="sm"
        title={actionLabel}
        loading={loading}
        loadingText={loadingText}
        disabled={disabled}
        onClick={onAction}
        leftIcon={icon}
        className={cn(
          "h-full gap-0 rounded-none border-0 shadow-none md:gap-1.5",
          loading ? "px-2.5" : "w-8 px-0 md:w-auto md:px-2.5",
        )}
      >
        <span className="sr-only md:not-sr-only">{actionLabel}</span>
      </AppButton>
    </div>
  );
}
