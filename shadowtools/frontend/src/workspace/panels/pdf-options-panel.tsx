"use client";

/* The settings of a PDF tool, drawn from its option list: selects, switches, numbers, text, colour, and the watermark style picker. */
import { FieldShell, SelectInput, TextArea, TextInput } from "@/components/admin/entity-fields";
import { AppCheckboxField, AppColorInput } from "@/components/custom";
import { PdfOptionMultiSelect, isToggleOption } from "@/components/tools/pdf/pdf-option-multi-select";
import { PositionFields } from "@/components/tools/pdf/position-fields";
import { useOptionalI18n } from "@/context/i18n-provider";
import { localizeCategoryText } from "@/i18n/category-text";
import { numberPlaceholder } from "@/lib/option-defaults";
import type { MigratedPdfToolConfig } from "@/tools/pdf";
import { WATERMARK_STYLES, watermarkStyleById } from "@/tools/pdf/watermark-styles";

interface Props {
  config: MigratedPdfToolConfig;
  values: Record<string, unknown>;
  effective: Record<string, unknown>;
  setValue: (patch: Record<string, unknown>) => void;
  disabled?: boolean;
}

/** Option form for a PDF tool. */
export function PdfOptionsPanel({ config, values, effective, setValue, disabled }: Props) {
  const { t } = useOptionalI18n();
  const L = <T extends string | undefined>(text: T) => localizeCategoryText(t, text);
  const watermark = Boolean(config.needsWatermarkStyles);
  const toggles = config.options.filter(isToggleOption);

  /** A new style also sets that style's own angle, opacity and colour, and puts it back in the middle. */
  const setStyles = (next: string[]) => {
    if (!next.length) return;
    const single = next.length === 1 ? watermarkStyleById(next[0]) : null;
    setValue({
      styles: next.join(","),
      style: next[next.length - 1],
      ...(single
        ? {
            rotation: single.rotation,
            ...(single.opacity !== undefined ? { opacity: Math.round(single.opacity * 100) } : {}),
            ...(single.color ? { colorHex: single.color } : {}),
          }
        : { rotation: "" }),
      offsetX: 0,
      offsetY: 0,
    });
  };

  return (
    <div className="grid gap-3" data-testid="pdf-options">
      {watermark && (
        <SelectInput
          id="opt-styles"
          label={t("pdfws.watermarkStyle")}
          disabled={disabled}
          value={String(effective.styles ?? effective.style ?? "diagonal").split(",")[0]}
          options={WATERMARK_STYLES.map((st) => ({ value: st.id, label: `${L(st.group)} · ${L(st.label)}` }))}
          onChange={(id) => setStyles([id])}
        />
      )}
      {config.options.map((f) => {
        if (watermark && (f.key === "style" || f.key === "font")) return null;
        if (watermark && f.key === "outlineColor" && !values.outline) return null;
        const val = values[f.key];
        if (f.type === "select" && f.options) {
          return (
            <SelectInput
              key={f.key}
              id={`opt-${f.key}`}
              label={L(f.label)}
              required={f.required}
              value={String(val ?? f.default ?? f.options[0]?.value ?? "")}
              disabled={disabled}
              options={f.options.map((o) => ({ ...o, label: L(o.label) }))}
              onChange={(v) => setValue({ [f.key]: v })}
            />
          );
        }
        if (isToggleOption(f) && toggles.length >= 2) {
          return f.key === toggles[0].key ? (
            <PdfOptionMultiSelect key="chips" options={config.options} values={values} disabled={disabled} onChange={setValue} />
          ) : null;
        }
        if (f.type === "checkbox") {
          return (
            <AppCheckboxField
              key={f.key}
              id={`opt-${f.key}`}
              label={L(f.label)}
              required={f.required}
              checked={Boolean(val)}
              disabled={disabled}
              onChange={(checked) => setValue({ [f.key]: checked })}
            />
          );
        }
        if (f.type === "textarea") {
          return (
            <TextArea
              key={f.key}
              id={`opt-${f.key}`}
              label={L(f.label)}
              required={f.required}
              rows={3}
              showCount={false}
              disabled={disabled}
              value={String(val ?? "")}
              placeholder={L(f.placeholder)}
              onChange={(v) => setValue({ [f.key]: v })}
            />
          );
        }
        if (f.type === "color") {
          return (
            <FieldShell key={f.key} id={`opt-${f.key}`} label={L(f.label)} required={f.required}>
              <AppColorInput
                id={`opt-${f.key}`}
                value={String(val ?? f.default ?? "#000000")}
                disabled={disabled}
                aria-label={L(f.label)}
                onChange={(hex) => setValue({ [f.key]: hex })}
              />
            </FieldShell>
          );
        }
        return (
          <TextInput
            key={f.key}
            id={`opt-${f.key}`}
            label={L(f.label)}
            required={f.required}
            type={f.type === "number" ? "number" : f.key.toLowerCase().includes("password") ? "password" : "text"}
            min={f.min}
            max={f.max}
            value={String(val ?? "")}
            placeholder={f.type === "number" ? numberPlaceholder(f.default, f.placeholder) : L(f.placeholder)}
            hint={L(f.help)}
            disabled={disabled}
            onChange={(v) => setValue({ [f.key]: f.type === "number" && v !== "" ? Number(v) : v })}
          />
        );
      })}
      {(watermark || config.needsPageNumberPreview) && (
        <PositionFields
          x={Number(effective.offsetX ?? 0)}
          y={Number(effective.offsetY ?? 0)}
          disabled={disabled}
          onChange={(o) => setValue({ offsetX: o.x, offsetY: o.y })}
        />
      )}
    </div>
  );
}
