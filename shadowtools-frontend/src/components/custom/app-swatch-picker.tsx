"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface AppSwatchPickerProps {
  value: string;
  onChange: (hex: string) => void;
  /** Quick colours; a rainbow button at the end opens the full system picker for any other colour. */
  swatches: string[];
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

/* Application-level colour chooser: preset dots plus a rainbow button that opens the full colour picker. */
export function AppSwatchPicker({ value, onChange, swatches, disabled, className, ...aria }: AppSwatchPickerProps) {
  return (
    <div className={cn("flex items-center gap-1.5", className)} role="group" aria-label={aria["aria-label"] ?? "Colour"}>
      {swatches.map((c) => (
        <button
          key={c}
          type="button"
          disabled={disabled}
          aria-label={`Colour ${c}`}
          aria-pressed={value.toLowerCase() === c.toLowerCase()}
          onClick={() => onChange(c)}
          className={cn("h-5 w-5 rounded-full border-2 border-white shadow ring-1 ring-border transition hover:scale-110 disabled:opacity-50", value.toLowerCase() === c.toLowerCase() && "ring-2 ring-primary")}
          style={{ backgroundColor: c }}
        />
      ))}
      <label
        title="Pick any colour"
        className="relative inline-flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white shadow ring-1 ring-border transition hover:scale-110"
        style={{ background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}
      >
        <span className="sr-only">Pick any colour</span>
        <input
          type="color"
          value={value}
          disabled={disabled}
          aria-label="Pick any colour"
          data-testid="sign-color-input"
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}
