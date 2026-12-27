"use client";

/* One colour field for the whole app: a swatch on the left opens the system colour picker, a text box on the right takes
 * a typed colour ("#1d4ed8", "1d4ed8", "#fff", "rgb(29, 78, 216)" or a name like "navy"). Both stay in sync, a valid
 * typed colour applies at once, and an invalid one is flagged and reverted when the field loses focus. */
import * as React from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { Input } from "@/components/ui/input";
import { parseColor } from "@/lib/color";
import { cn } from "@/lib/utils";

export interface AppColorInputProps {
  id?: string;
  value: string;
  /** Always called with a normalized "#rrggbb". */
  onChange: (hex: string) => void;
  disabled?: boolean;
  className?: string;
  /** Show only the swatch (opens the system picker); no text box. */
  swatchOnly?: boolean;
  /** Swatch size classes, default "h-10 w-12". */
  swatchClassName?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}

export function AppColorInput({
  id,
  value,
  onChange,
  disabled,
  className,
  swatchOnly = false,
  swatchClassName,
  ...aria
}: AppColorInputProps) {
  const { t } = useOptionalI18n();
  const current = parseColor(value) ?? "#000000";
  const [draft, setDraft] = React.useState(current);
  const [focused, setFocused] = React.useState(false);
  const typed = parseColor(draft);
  const invalid = draft.trim() !== "" && typed === null;
  const errorId = id ? `${id}-color-error` : undefined;

  // follow outside changes (picker, reset, preset) while the user is not typing
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (!focused) setDraft(current);
  }, [current, focused]);

  const onText = (v: string) => {
    setDraft(v);
    const hex = parseColor(v);
    if (hex && hex !== current) onChange(hex);
  };

  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-stretch">
        <label
          className={cn(
            "ui-swatch ui-hit-target relative shrink-0 cursor-pointer overflow-hidden rounded-lg border border-input",
            swatchClassName ?? "h-[var(--control-md)] w-12",
            "focus-within:z-10 focus-within:ring-2 focus-within:ring-ring coarse:min-h-[var(--touch-target)]",
            !swatchOnly && "rounded-r-none border-r-0",
            disabled && "cursor-not-allowed opacity-60",
          )}
          title={t("colour.pick")}
        >
          <span className="absolute inset-0" style={{ backgroundColor: typed ?? current }} aria-hidden="true" />
          <input
            type="color"
            value={typed ?? current}
            onChange={(e) => {
              setDraft(e.target.value);
              onChange(e.target.value.toLowerCase());
            }}
            disabled={disabled}
            aria-label={`${aria["aria-label"] ?? t("colour.colour")}: ${t("colour.picker")}`}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            data-testid={swatchOnly ? "color-native" : "color-swatch"}
          />
        </label>
        {!swatchOnly && (
          <Input
            id={id}
            value={draft}
            onChange={(e) => onText(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              setDraft(typed ?? current);
            }}
            disabled={disabled}
            spellCheck={false}
            autoComplete="off"
            placeholder="#1d4ed8"
            aria-invalid={invalid || undefined}
            aria-label={aria["aria-label"]}
            aria-describedby={[aria["aria-describedby"], invalid ? errorId : undefined].filter(Boolean).join(" ") || undefined}
            className={cn("min-w-0 flex-1 rounded-l-none font-mono text-sm", invalid && "border-destructive")}
            data-testid="color-text"
          />
        )}
      </div>
      {invalid && !swatchOnly && (
        <p id={errorId} className="text-xs text-destructive">
          {t("colour.invalid")}
        </p>
      )}
    </div>
  );
}
