"use client";

/** App slider component (custom area). */
import * as React from "react";
import { cn } from "@/lib/utils";

export interface AppSliderProps {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  disabled?: boolean;
  className?: string;
  /** Classes for the range input itself (width, height, accent colour); merged over the defaults. */
  inputClassName?: string;
  /** Stretch the wrapper and the input to the full available width. */
  fullWidth?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
}

/* Application-level range slider with an optional inline label, themed with the primary colour. */
export function AppSlider({
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  disabled,
  className,
  inputClassName,
  fullWidth = false,
  ...aria
}: AppSliderProps) {
  return (
    <label
      className={cn(
        "inline-flex items-center gap-2 text-xs text-muted-foreground",
        fullWidth && "flex w-full min-w-0 flex-1",
        disabled && "opacity-60",
        className,
      )}
    >
      {label && <span>{label}</span>}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={aria["aria-label"] ?? label}
        data-testid={aria["data-testid"]}
        onChange={(e) => onValueChange(Number(e.target.value))}
        className={cn(
          "h-4 cursor-pointer accent-primary disabled:cursor-not-allowed",
          fullWidth ? "w-full min-w-0 flex-1" : "w-24",
          inputClassName,
        )}
      />
    </label>
  );
}
