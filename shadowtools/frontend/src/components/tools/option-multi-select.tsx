"use client";

/** Option multi select component (tools area). */
import { AppMultiSelect } from "@/components/custom";
import { AppLabel } from "@/components/custom/app-label";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/catalogs";
import type { OptionValues } from "./options-form";

interface Props {
  /** The optional on/off fields to show as chips. */
  fields: OptionField[];
  values: OptionValues;
  disabled?: boolean;
  /** Called with each field name that is switched, so the form can mark it touched. */
  onToggle: (name: string) => void;
  onChange: (values: OptionValues) => void;
}

/** A tool's optional on/off settings as one multi-select, in place of a tall list of boxes. */
export function OptionMultiSelect({ fields, values, disabled, onToggle, onChange }: Props) {
  const { t, locale } = useOptionalI18n();
  const heading = t("workspace.optionsChips");
  const nameOf = (f: OptionField) => (locale === "kh" && f.labelKh?.trim() ? f.labelKh : f.label);

  return (
    <div data-testid="opt-multi" className="space-y-0">
      <AppLabel htmlFor="opt-multi" className="mb-2 block text-xs font-medium text-foreground/80">
        {heading === "workspace.optionsChips" ? "Options" : heading}
      </AppLabel>
      <AppMultiSelect
        id="opt-multi"
        optionIdPrefix="opt-"
        disabled={disabled}
        placeholder={t("toolUi.chooseOptions")}
        options={fields.map((f) => ({ value: f.name, label: nameOf(f) }))}
        value={fields.filter((f) => values[f.name] === true).map((f) => f.name)}
        onChange={(next) => {
          const merged = { ...values };
          for (const f of fields) {
            const on = next.includes(f.name);
            if ((values[f.name] === true) !== on) {
              onToggle(f.name);
              merged[f.name] = on;
            }
          }
          onChange(merged);
        }}
      />
    </div>
  );
}
