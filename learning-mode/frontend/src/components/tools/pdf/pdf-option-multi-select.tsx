"use client";

/* Multi-select for PDF tool option fields that accept several values. */
import { AppMultiSelect } from "@/components/custom";
import { FieldShell } from "@/components/admin/entity-fields";
import type { PdfToolOptionField } from "@/tools/pdf/operations";
import { useOptionalI18n } from "@/context/i18n-provider";
import { localizeCategoryText } from "@/i18n/category-text";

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
  const { t } = useOptionalI18n();
  const toggles = options.filter(isToggleOption);
  return (
    <FieldShell id="opt-multi" label={t("toolUi.settings")}>
      <div data-testid="opt-multi">
        <AppMultiSelect
          id="opt-multi"
          optionIdPrefix="opt-"
          disabled={disabled}
          placeholder={t("toolUi.chooseSettings")}
          options={toggles.map((c) => ({ value: c.key, label: localizeCategoryText(t, c.label) }))}
          value={toggles.filter((c) => Boolean(values[c.key])).map((c) => c.key)}
          onChange={(next) => onChange(Object.fromEntries(toggles.map((c) => [c.key, next.includes(c.key)])))}
        />
      </div>
    </FieldShell>
  );
}
