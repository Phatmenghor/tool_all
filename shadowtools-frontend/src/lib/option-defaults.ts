/**
 * One rule for every tool's number options: the field starts empty, the placeholder shows the default, the user can
 * clear it at any time, and an empty field means "use the default" when the tool runs.
 */

export const isEmptyValue = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

/** Values with every empty entry replaced by its default (entries without a default stay as they are). */
export function fillDefaults<V>(values: Record<string, V>, defaults: Record<string, V | undefined>): Record<string, V> {
  const out: Record<string, V> = { ...values };
  for (const [k, d] of Object.entries(defaults)) {
    if (d !== undefined && isEmptyValue(out[k])) out[k] = d;
  }
  return out;
}

/** Placeholder for a number field: "Default: 65" when it has a default, otherwise the given fallback. */
export function numberPlaceholder(def: unknown, fallback?: string, label = "Default"): string | undefined {
  return def !== undefined && def !== null && def !== "" ? `${label}: ${def}` : fallback;
}
