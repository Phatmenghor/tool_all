"use client";

/* One font-style field for the whole app: size (pt) and colour side by side in one compact control.
 * - Empty size / colour means "use the default", which is shown faded (same rule as every number field).
 * - Compact mode (per-item style): a swatch only, with a small reset when the item has its own style.
 * - showHex mode (the default style for many items): the swatch plus the smart colour text box. */
import { useOptionalI18n } from "@/context/i18n-provider";
import { Bold, RotateCcw, Type } from "lucide-react";
import { AppColorInput } from "@/components/custom/app-color-input";
import { Input } from "@/components/ui/input";
import { parseColor } from "@/lib/color";
import { cn } from "@/lib/utils";

/** "" = use the default (size, colour or bold). */
interface FontStyleValue {
  size: number | "";
  color: string;
  bold?: boolean | "";
}

export interface AppFontStyleInputProps {
  id?: string;
  /** Spoken name, e.g. "Header left". */
  label?: string;
  value: FontStyleValue;
  /** What an empty size / colour falls back to (shown faded). */
  defaults: { size: number; color: string; bold?: boolean };
  onChange: (v: FontStyleValue) => void;
  min?: number;
  max?: number;
  /** Show the colour as text too (for a default style); otherwise a swatch only. */
  showHex?: boolean;
  disabled?: boolean;
  className?: string;
}

export function AppFontStyleInput({
  id,
  label: labelProp,
  value,
  defaults,
  onChange,
  min = 6,
  max = 72,
  showHex,
  disabled,
  className,
}: AppFontStyleInputProps) {
  const { t } = useOptionalI18n();
  const label = labelProp ?? t("sharedUi.text");
  const ownColor = parseColor(value.color);
  const shownColor = ownColor ?? defaults.color;
  // Match the default field height for the full-width style and use the small size for each item.
  const height = showHex ? "h-[var(--control-md)]" : "h-[var(--control-sm)]";
  const ownBold = typeof value.bold === "boolean";
  const isBold = ownBold ? (value.bold as boolean) : !!defaults.bold;
  const custom = value.size !== "" || !!ownColor || ownBold;

  const boldBtn = (
    <button
      type="button"
      onClick={() => onChange({ ...value, bold: !isBold })}
      disabled={disabled}
      aria-pressed={isBold}
      aria-label={t("sharedUi.boldAria", { label })}
      title={t(isBold ? "sharedUi.boldTitle" : "sharedUi.regularTitle")}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-[var(--r-control-sm)] border",
        height,
        showHex ? "w-[var(--control-md)]" : "w-[var(--control-sm)]",
        "transition disabled:cursor-not-allowed disabled:opacity-50",
        isBold
          ? "border-primary/60 bg-primary/15 text-primary"
          : "border-border bg-[var(--bg-surface)] text-muted-foreground hover:text-foreground",
        !ownBold && !showHex && "border-dashed",
      )}
      data-testid={id ? `${id}-bold` : "font-bold"}
    >
      <Bold className="h-4 w-4" strokeWidth={isBold ? 3 : 2} aria-hidden="true" />
    </button>
  );

  const setSize = (raw: string) => {
    if (raw === "") return onChange({ ...value, size: "" });
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    onChange({ ...value, size: Math.max(0, Math.min(max, n)) });
  };
  // keep a typed size inside the range once the user leaves the box
  const onSizeBlur = () => {
    if (value.size !== "" && value.size < min) onChange({ ...value, size: min });
  };

  const sizeBox = (
    <div
      className={cn(
        "flex items-center rounded-[var(--r-control-sm)] border coarse:min-h-[var(--touch-target)]",
        height,
        "border-input bg-card px-2",
        disabled && "opacity-50",
      )}
      title={t("sharedUi.fontSize")}
    >
      <Type className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <Input
        id={id ? `${id}Size` : undefined}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        value={value.size === "" ? "" : String(value.size)}
        placeholder={String(defaults.size)}
        onChange={(e) => setSize(e.target.value)}
        onBlur={onSizeBlur}
        disabled={disabled}
        aria-label={t("sharedUi.fontSizeAria", { label })}
        className="h-[var(--control-sm)] w-11 rounded-none border-0 bg-transparent px-1 text-center tabular-nums shadow-none focus-visible:-outline-offset-2"
        data-testid={id ? `${id}-size` : "font-size"}
      />
      <span className="text-xs text-muted-foreground">pt</span>
    </div>
  );

  if (showHex) {
    return (
      <div className={cn("flex flex-wrap items-start gap-2", className)}>
        {sizeBox}
        {boldBtn}
        <AppColorInput
          id={id ? `${id}Color` : undefined}
          value={shownColor}
          onChange={(hex) => onChange({ ...value, color: hex })}
          disabled={disabled}
          aria-label={t("sharedUi.colourAria", { label })}
          className="min-w-[10rem] flex-1"
        />
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {sizeBox}
      {boldBtn}
      <label
        className={cn(
          "ui-swatch ui-hit-target relative h-[var(--control-sm)] w-[var(--control-sm)] shrink-0 cursor-pointer overflow-hidden rounded-[var(--r-control-sm)] border border-input",
          ownColor ? "border-border" : "border-dashed border-muted-foreground/40",
          disabled && "cursor-not-allowed opacity-50",
        )}
        title={ownColor ? t("sharedUi.colourTitle", { color: ownColor }) : t("sharedUi.defaultColour", { color: defaults.color })}
      >
        <span
          className={cn("absolute inset-1 rounded-sm", !ownColor && "opacity-45")}
          style={{ backgroundColor: shownColor }}
          aria-hidden="true"
        />
        <input
          type="color"
          value={shownColor}
          onChange={(e) => onChange({ ...value, color: e.target.value.toLowerCase() })}
          disabled={disabled}
          aria-label={t("sharedUi.colourAria", { label })}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          data-testid={id ? `${id}-color` : "font-color"}
        />
      </label>
      {custom && !disabled && (
        <button
          type="button"
          onClick={() => onChange({ size: "", color: "", bold: "" })}
          title={t("sharedUi.useDefaultStyle")}
          aria-label={t("sharedUi.useDefaultStyleAria", { label })}
          className="flex h-[var(--control-sm)] w-[var(--control-sm)] shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
          data-testid={id ? `${id}-reset` : "font-reset"}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
