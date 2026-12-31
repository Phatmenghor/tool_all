/* Fills missing Khmer copy of a tool's option fields from the categoryText translations. */
import { humanize } from "@/tools/client/api/core/fields";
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

/** A catalogue label that is only the option name in title case, with a unit or acronym written wrongly ("Ttl Sec", "Url"). */
const BADLY_CASED = /\b(Api|Cidrs|Cors|Cpu|Csv|Db|Dns|Html|Http|Id|Ip|Json|Jwt|Kb|Mb|Ms|Rps|Sec|Tls|Ttl|Uri|Url|Ws|Xml)\b/;

/** "Ttl Sec" -> "TTL (sec)". A label somebody wrote by hand is returned as it is. */
function properLabel(name: string, label: string, type: string): string {
  const raw = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  // "opacityPercent" shown as a label is the field name itself. A checkbox named "fromJson" is a method name: kept.
  if (label === name && type !== "boolean" && /[a-z][A-Z]/.test(name)) return humanize(name);
  return label.toLowerCase() === raw && BADLY_CASED.test(label) ? humanize(name) : label;
}

/** Choices whose word means something else in another tool: "volume" of requests is not sound volume. */
function choiceKh(t: Translate, f: OptionField, value: string): string | undefined {
  if (value !== "volume") return undefined;
  const has = (other: string) => f.options?.some((o) => o.value === other);
  if (has("concurrency")) return lookupCategoryText(t, "Request volume");
  return has("filesystem") || has("postgres") ? lookupCategoryText(t, "Docker volume") : undefined;
}

/** One option field with its Khmer label, help, placeholder, example and choices filled in. */
function localizeField(t: Translate, f: OptionField): OptionField {
  const label = properLabel(f.name, fieldName(f.label), f.type);
  // A "Khmer" label that only repeats the English one follows the corrected English.
  const labelKh = f.labelKh === f.label ? label : f.labelKh;
  return {
    ...f,
    label,
    labelKh: pick(t, labelKh, label),
    helpKh: pick(t, f.helpKh, f.help),
    placeholderKh: pick(t, f.placeholderKh, f.placeholder),
    exampleKh: pick(t, f.exampleKh, f.example),
    options: f.options?.map((o) => ({ ...o, labelKh: choiceKh(t, f, o.value) ?? pick(t, o.labelKh, o.label) })),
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
