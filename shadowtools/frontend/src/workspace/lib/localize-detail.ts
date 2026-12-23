/* Fills missing Khmer copy of a tool's option fields from the catalogText translations. */
import type { OptionField, ToolDefinitionJson, ToolDetail } from "@/features/catalogs";
import { catalogTextKey } from "@/i18n/catalog-text";

type Translate = (key: string) => string;

/** The Khmer text for English `en`, or `existing` when it is set, or undefined when there is none. */
function pick(t: Translate, existing: string | null | undefined, en: string | undefined): string | undefined {
  if (existing?.trim()) return existing;
  if (!en) return undefined;
  const key = `catalogText.${catalogTextKey(en)}`;
  const out = t(key);
  return out === key ? undefined : out;
}

/** One option field with its Khmer label, help, placeholder, example and choices filled in. */
function localizeField(t: Translate, f: OptionField): OptionField {
  return {
    ...f,
    labelKh: pick(t, f.labelKh, f.label),
    helpKh: pick(t, f.helpKh, f.help),
    placeholderKh: pick(t, f.placeholderKh, f.placeholder),
    exampleKh: pick(t, f.exampleKh, f.example),
    options: f.options?.map((o) => ({ ...o, labelKh: pick(t, o.labelKh, o.label) })),
  };
}

/** The definition with every option field and workspace label localised. */
function localizeDefinition(t: Translate, d: ToolDefinitionJson): ToolDefinitionJson {
  const ws = d.workspace;
  return {
    ...d,
    options: (d.options ?? []).map((f) => localizeField(t, f)),
    workspace: ws && {
      ...ws,
      inputLabelKh: pick(t, ws.inputLabelKh, ws.inputLabelEn ?? undefined) ?? ws.inputLabelKh,
      inputPlaceholderKh: pick(t, ws.inputPlaceholderKh, ws.inputPlaceholderEn ?? undefined) ?? ws.inputPlaceholderKh,
      examples: ws.examples?.map((e) => ({ ...e, labelKh: pick(t, e.labelKh, e.label) ?? e.labelKh })),
    },
  };
}

/** A tool detail whose option fields carry Khmer copy even when the catalog data has none. */
export function localizeToolDetail(t: Translate, detail: ToolDetail): ToolDetail {
  return { ...detail, definition: localizeDefinition(t, detail.definition) };
}
