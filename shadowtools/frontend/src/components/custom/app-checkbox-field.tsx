"use client";

/** App checkbox field component (custom area). */
import { useOptionalI18n } from "@/context/i18n-provider";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface AppCheckboxFieldProps {
  id?: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  required?: boolean;
  hint?: string;
  onLabel?: string;
  offLabel?: string;
  className?: string;
  /** Compact box with the label beside it (no title row, no bordered frame). */
  inline?: boolean;
  "data-testid"?: string;
}

/** Titled checkbox field matching the top-label + h-10 box geometry of inputs and selects. */
export function AppCheckboxField({
  id,
  label,
  checked,
  onChange,
  disabled = false,
  required = false,
  hint,
  onLabel,
  offLabel,
  className,
  inline = false,
  "data-testid": testId,
}: AppCheckboxFieldProps) {
  const { t } = useOptionalI18n();
  if (inline) {
    return (
      <label
        className={cn(
          "flex items-center gap-2 text-xs text-muted-foreground",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
          className,
        )}
      >
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(c) => onChange(c === true)}
          disabled={disabled}
          required={required}
          className="h-3.5 w-3.5"
          data-testid={testId}
        />
        {label}
      </label>
    );
  }
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id} className="block text-xs font-medium text-foreground/80">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <div
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className={cn(
          "flex h-10 w-full items-center gap-2.5 rounded-xl border border-[var(--border-subtle-hex)] bg-[var(--bg-surface)] px-3.5 text-sm transition-colors",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-border hover:bg-[var(--bg-surface-hover)]",
        )}
      >
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(c) => onChange(c === true)}
          disabled={disabled}
          onClick={(e) => e.stopPropagation()}
          data-testid={testId}
        />
        <span className={cn("min-w-0 truncate text-sm font-medium", checked ? "text-foreground" : "text-muted-foreground")}>
          {checked ? (onLabel ?? t("colour.enabled")) : (offLabel ?? t("colour.disabled"))}
        </span>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
