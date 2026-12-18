"use client";

import { AppMultiSelect } from "@/components/custom";
import { FieldShell } from "@/components/admin/entity-fields";
import type { PdfToolOptionField } from "@/tools/pdf/catalog";

type Values = Record<string, unknown>;

/** True when a PDF tool option is an optional on/off setting (shown inside the multi-select). */
export const isToggleOption = (o: PdfToolOptionField) => o.type === "checkbox" && !o.required;

interface Props {
  options: PdfToolOptionField[];
  values: Values;
  disabled?: boolean;
  onChange: (patch: Values) => void;
}

/** All of a PDF tool's optional on/off settings as one multi-select. */
export function PdfOptionMultiSelect({ options, values, disabled, onChange }: Props) {
  const toggles = options.filter(isToggleOption);
  return (
    <FieldShell id="opt-multi" label="Settings">
      <div data-testid="opt-multi">
        <AppMultiSelect
          id="opt-multi"
          optionIdPrefix="opt-"
          disabled={disabled}
          placeholder="Choose settings…"
          options={toggles.map((c) => ({ value: c.key, label: c.label }))}
          value={toggles.filter((c) => Boolean(values[c.key])).map((c) => c.key)}
          onChange={(next) => onChange(Object.fromEntries(toggles.map((c) => [c.key, next.includes(c.key)])))}
        />
      </div>
    </FieldShell>
  );
}
