"use client";

/* One margin field for the whole app: Top / Right / Bottom / Left laid out around a small page, so it is clear which
 * side each number sets. The lock in the middle links all four: typing in one sets them all. Empty means "use the
 * default", which is shown as the placeholder (same rule as every other number field). */
import { useOptionalI18n } from "@/context/i18n-provider";
import { Link2, Link2Off } from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type MarginSide = "top" | "right" | "bottom" | "left";
type MarginValues = Record<MarginSide, number | "">;

export interface AppMarginInputProps {
  /** Ids are `${idPrefix}Top`, `${idPrefix}Right`, … (e.g. "opt-margin" → "opt-marginTop"). */
  idPrefix: string;
  label?: string;
  value: MarginValues;
  /** Placeholder per side when empty. */
  defaults?: Partial<Record<MarginSide, number>>;
  onChange: (v: MarginValues) => void;
  min?: number;
  max?: number;
  unit?: string;
  disabled?: boolean;
  className?: string;
  /** Quick values for all four sides, e.g. [{ label: "None", value: 0 }]. */
  presets?: { label: string; value: number }[];
  hint?: React.ReactNode;
}

const SIDES: MarginSide[] = ["top", "right", "bottom", "left"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function AppMarginInput({
  idPrefix,
  label: labelProp,
  value,
  defaults = {},
  onChange,
  min = 0,
  max = 200,
  unit = "pt",
  disabled,
  className,
  presets,
  hint,
}: AppMarginInputProps) {
  const { t } = useOptionalI18n();
  const label = labelProp ?? t("sharedUi.margins");
  const allSame = SIDES.every((s) => value[s] === value.top);
  const [linked, setLinked] = React.useState(false);

  const set = (side: MarginSide, raw: string) => {
    const v: number | "" = raw === "" ? "" : Math.max(min, Math.min(max, Number(raw)));
    if (raw !== "" && !Number.isFinite(Number(raw))) return;
    onChange(linked ? { top: v, right: v, bottom: v, left: v } : { ...value, [side]: v });
  };

  const box = (side: MarginSide, pos: string) => (
    <div className={cn("flex flex-col items-center gap-0.5", pos)}>
      <label htmlFor={`${idPrefix}${cap(side)}`} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t(`sharedUi.${side}`)}
      </label>
      <Input
        id={`${idPrefix}${cap(side)}`}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        value={value[side] === "" ? "" : String(value[side])}
        placeholder={defaults[side] !== undefined ? String(defaults[side]) : "0"}
        onChange={(e) => set(side, e.target.value)}
        disabled={disabled}
        aria-label={t("sharedUi.marginAria", { side: t(`sharedUi.${side}`), unit })}
        className="w-[4.5rem] px-2 text-center tabular-nums"
        data-testid={`margin-${side}`}
      />
    </div>
  );

  return (
    <fieldset className={cn("space-y-2", className)} disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">
        {label} <span className="font-normal text-muted-foreground">({unit})</span>
      </legend>
      <div className="grid grid-cols-[auto_1fr_auto] grid-rows-[auto_auto_auto] items-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle-hex)] bg-muted/20 p-3 sm:max-w-sm">
        {box("top", "col-start-2 row-start-1")}
        {box("left", "col-start-1 row-start-2")}
        <div className="col-start-2 row-start-2 flex min-h-16 items-center justify-center rounded-md border border-border bg-background">
          <button
            type="button"
            onClick={() => {
              const next = !linked;
              setLinked(next);
              if (next && !allSame) onChange({ top: value.top, right: value.top, bottom: value.top, left: value.top });
            }}
            aria-pressed={linked}
            title={t(linked ? "sharedUi.unlinkSides" : "sharedUi.linkSides")}
            className={cn(
              "flex items-center gap-1 rounded-md px-2 py-1 text-xs transition hover:bg-muted",
              linked ? "text-primary" : "text-muted-foreground",
            )}
            data-testid="margin-link"
          >
            {linked ? <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />}
            {t(linked ? "sharedUi.allSides" : "sharedUi.eachSide")}
          </button>
        </div>
        {box("right", "col-start-3 row-start-2")}
        {box("bottom", "col-start-2 row-start-3")}
      </div>
      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5 sm:max-w-sm" role="group" aria-label={t("sharedUi.presets", { label })}>
          {presets.map((p) => {
            const active = SIDES.every((s) => (value[s] === "" ? defaults[s] : value[s]) === p.value);
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => onChange({ top: p.value, right: p.value, bottom: p.value, left: p.value })}
                aria-pressed={active}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition",
                  active
                    ? "border-primary/60 bg-primary/15 text-primary"
                    : "border-[var(--border-subtle-hex)] text-muted-foreground hover:border-primary/50 hover:text-foreground",
                )}
                data-testid={`margin-preset-${p.value}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      )}
      {hint && <p className="text-xs text-muted-foreground sm:max-w-sm">{hint}</p>}
    </fieldset>
  );
}
