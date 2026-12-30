"use client";

/** App select component (custom area). */
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface AppSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface AppSelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  /** "sm" is a compact toolbar size (32px). */
  size?: "sm" | "md" | "lg";
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "data-testid"?: string;
}

/* Application-level Select: the themed dropdown (not the browser's native list), without a label wrapper, for toolbars and forms. */
export function AppSelect({ id, value, onValueChange, options, placeholder, disabled, size = "md", className, ...aria }: AppSelectProps) {
  const sizes = {
    sm: "h-[var(--control-sm)] rounded-[var(--r-control-sm)] px-2.5 text-xs",
    md: undefined,
    lg: "h-[var(--control-lg)]",
  };
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger
        id={id}
        className={cn("w-auto min-w-28 max-w-56", sizes[size], className)}
        aria-label={aria["aria-label"]}
        aria-invalid={aria["aria-invalid"]}
        aria-describedby={aria["aria-describedby"]}
        data-testid={aria["data-testid"]}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.disabled} className={size === "sm" ? "text-xs" : undefined}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
