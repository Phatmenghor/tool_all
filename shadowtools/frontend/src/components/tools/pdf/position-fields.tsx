"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { AppIconButton, AppInput } from "@/components/custom";
import { FieldShell } from "@/components/admin/entity-fields";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

interface Props {
  /** Offset from the standard place, in % of the page (x to the right, y down). Follows dragging on the preview. */
  x: number;
  y: number;
  disabled?: boolean;
  onChange: (offset: { x: number; y: number }) => void;
}

const shown = (n: number) => String(Math.round(n * 10) / 10);
const clamp = (raw: string) => (raw.trim() === "" || !Number.isFinite(Number(raw)) ? 0 : Math.max(-100, Math.min(100, Number(raw))));

/** One number box that can be cleared while typing: the text is kept as typed, and only a real change from outside (a drag on the preview) replaces it. */
function OffsetBox({
  id,
  label,
  shortLabel,
  placeholder,
  value,
  disabled,
  onValue,
}: {
  id: string;
  label: string;
  shortLabel: string;
  placeholder: string;
  value: number;
  disabled?: boolean;
  onValue: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  // an empty or half-typed box counts as 0; show the draft only while it still means the same number as the page does
  const text = draft !== null && clamp(draft) === value ? draft : shown(value);
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="block truncate text-xs text-muted-foreground">
        {shortLabel}
      </label>
      <AppInput
        id={id}
        type="number"
        step="any"
        inputMode="decimal"
        aria-label={label}
        placeholder={placeholder}
        disabled={disabled}
        className="h-[var(--control-md)] tabular-nums"
        value={text}
        onChange={(e) => {
          setDraft(e.target.value);
          onValue(clamp(e.target.value));
        }}
        onBlur={() => setDraft(null)}
      />
    </div>
  );
}

/** Two number boxes that mirror where the stamp sits on the preview: drag the stamp and they update, type here and it moves. */
export function PositionFields({ x, y, disabled, onChange }: Props) {
  const tr = usePdfUi();
  return (
    <FieldShell id="opt-position-x" label={tr("Position (% of page)")}>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2" data-testid="position-fields">
        <OffsetBox
          id="opt-position-x"
          label={tr("Across (%)")}
          shortLabel={tr("Across")}
          placeholder={tr("Across")}
          value={x}
          disabled={disabled}
          onValue={(n) => onChange({ x: n, y })}
        />
        <OffsetBox
          id="opt-position-y"
          label={tr("Down (%)")}
          shortLabel={tr("Down")}
          placeholder={tr("Down")}
          value={y}
          disabled={disabled}
          onValue={(n) => onChange({ x, y: n })}
        />
        <AppIconButton
          variant="outline"
          label={tr("Reset position")}
          disabled={disabled || (x === 0 && y === 0)}
          className="size-[var(--control-md)] shrink-0"
          onClick={() => onChange({ x: 0, y: 0 })}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
        </AppIconButton>
      </div>
    </FieldShell>
  );
}
