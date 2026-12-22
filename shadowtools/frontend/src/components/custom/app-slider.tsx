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
  "aria-label"?: string;
  "data-testid"?: string;
}

/* Application-level range slider with an optional inline label, themed with the primary colour. */
export function AppSlider({ value, onValueChange, min = 0, max = 100, step = 1, label, disabled, className, ...aria }: AppSliderProps) {
  return (
    <label className={cn("inline-flex items-center gap-2 text-xs text-muted-foreground", disabled && "opacity-60", className)}>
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
        className="h-4 w-24 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
    </label>
  );
}
