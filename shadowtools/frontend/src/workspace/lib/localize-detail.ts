/* Fills missing Khmer copy of a tool's option fields from the categoryText translations. */
import type { OptionField, ToolDefinitionJson, ToolDetail } from "@/features/categories";
import { lookupCategoryText } from "@/i18n/category-text";

type Translate = (key: string) => string;

/** True when a Khmer field really holds Khmer (a Khmer field that repeats English text is a leftover of the data). */
const hasKhmer = (text: string) => /[\u1780-\u17ff]/.test(text);

/** The Khmer text for English `en`: the data's Khmer when it has Khmer script, else the lookup, else whatever the data has. */
function pick(t: Translate, existing: string | null | undefined, en: string | undefined): string | undefined {
  const kh = existing?.trim();
  if (kh && hasKhmer(kh)) return existing ?? undefined;
  return lookupCategoryText(t, en) ?? lookupCategoryText(t, kh) ?? (kh ? existing! : undefined);
}

/** Some catalogue rows hold a sample document where the field name belongs: show a plain "Input" instead. */
const fieldName = (label: string) => (label.length > 20 && /^\s*[{[]/.test(label) ? "Input" : label);

/** One option field with its Khmer label, help, placeholder, example and choices filled in. */
function localizeField(t: Translate, f: OptionField): OptionField {
  return {
    ...f,
    label: fieldName(f.label),
    labelKh: pick(t, f.labelKh, fieldName(f.label)),
    helpKh: pick(t, f.helpKh, f.help),
    placeholderKh: pick(t, f.placeholderKh, f.placeholder),
    exampleKh: pick(t, f.exampleKh, f.example),
    options: f.options?.map((o) => ({ ...o, labelKh: pick(t, o.labelKh, o.label) })),
  };
}

/** The definition with every option field and workspace label localised. */
function localizeDefinition(t: Translate, d: ToolDefinitionJson, khmer: boolean): ToolDefinitionJson {
  const ws = d.workspace;
  // The file boxes have no Khmer field in the data, so their English label is swapped at render time.
  const boxLabel = (label: string) => (khmer ? (lookupCategoryText(t, label) ?? label) : label);
  return {
    ...d,
    files: d.files && { ...d.files, label: boxLabel(d.files.label) },
    extraFile: d.extraFile && { ...d.extraFile, label: boxLabel(d.extraFile.label) },
    options: (d.options ?? []).map((f) => localizeField(t, f)),
    workspace: ws && {
      ...ws,
      inputLabelKh: pick(t, ws.inputLabelKh, ws.inputLabelEn ?? undefined) ?? ws.inputLabelKh,
      inputPlaceholderKh: pick(t, ws.inputPlaceholderKh, ws.inputPlaceholderEn ?? undefined) ?? ws.inputPlaceholderKh,
      examples: ws.examples?.map((e) => ({ ...e, labelKh: pick(t, e.labelKh, e.label) ?? e.labelKh })),
    },
  };
}

/** A tool detail whose option fields carry Khmer copy even when the category data has none. */
export function localizeToolDetail(t: Translate, detail: ToolDetail, khmer = false): ToolDetail {
  return { ...detail, definition: localizeDefinition(t, detail.definition, khmer) };
}
