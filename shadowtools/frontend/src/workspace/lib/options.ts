/* Helpers over a tool's option fields: what changed from the default, one-line summaries, and what may be remembered. */
import type { OptionField } from "@/features/categories";
import { defaultsFor, isFieldHidden, type OptionValues } from "@/components/tools/options-form";
import { isSensitiveField } from "./sensitive";

/** An empty box means "use the default", so it counts as unchanged. */
const sameValue = (a: unknown, b: unknown) => (a === undefined || a === "" ? true : String(a) === String(b));

/** Option fields that sit in the popover and currently differ from their default. */
export function changedFields(fields: OptionField[], values: OptionValues): OptionField[] {
  return fields.filter((f) => !isFieldHidden(f, fields, values) && !sameValue(values[f.name], f.default));
}

/** Short, readable text for one option value ("2 spaces", "on", "interface"). */
function displayValue(f: OptionField, v: unknown, locale: string, onLabel = "on", offLabel = "off"): string {
  if (typeof v === "boolean") return v ? onLabel : offLabel;
  if (f.type === "select") {
    const o = f.options?.find((x) => x.value === String(v));
    return (locale === "kh" && o?.labelKh?.trim() ? o.labelKh : o?.label) ?? String(v);
  }
  return String(v);
}

/** The small grey summary beside the Options button: the options that are not at their default, otherwise the first few. */
export function optionSummary(fields: OptionField[], values: OptionValues, locale: string, limit = 3, on = "on", off = "off"): string[] {
  const changed = changedFields(fields, values);
  // Nothing changed: show the first few fields, but not a number whose 0 only means "automatic" ("Year: 0").
  const automatic = (f: OptionField) =>
    f.type === "number" && Number(values[f.name] ?? f.default) === 0 && /\b0\s*(=|means)/i.test(f.help ?? "");
  const pool = changed.length ? changed : fields.filter((f) => !isFieldHidden(f, fields, values) && !automatic(f));
  return pool
    .slice(0, limit)
    .map((f) => {
      const v = values[f.name] ?? f.default;
      if (v === undefined || v === "") return null;
      const label = locale === "kh" && f.labelKh?.trim() ? f.labelKh : f.label;
      if (typeof v === "boolean") return v ? label : `${label}: ${off}`;
      const shown = isSensitiveField(f) ? "••••••" : displayValue(f, v, locale, on, off);
      return f.type === "select" ? shown : `${label}: ${shown}`;
    })
    .filter((x): x is string => Boolean(x));
}

/** Values that may be saved on this device: no textarea content and nothing that looks secret, and only what differs from the default. */
export function rememberable(fields: OptionField[], values: OptionValues): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const f of fields) {
    if (f.type === "textarea" || isSensitiveField(f)) continue;
    const v = values[f.name];
    if (v === undefined || v === "" || sameValue(v, f.default)) continue;
    out[f.name] = v;
  }
  return out;
}

/** Starting values: each field's default, then the preset options of a preset tool page (only plain values). */
export function mergeDefaults(fields: OptionField[] | undefined, presetOptions?: Record<string, unknown> | null): OptionValues {
  const base = defaultsFor(fields ?? []);
  if (!presetOptions) return base;
  const merged: OptionValues = { ...base };
  for (const [k, v] of Object.entries(presetOptions)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") merged[k] = v;
  }
  return merged;
}
