/* Bilingual names, summaries and option explanations for the YAML seed and guides. */
import type { DocText } from "../types";
import type { YamlOption } from "@/tools/client/yaml/tools/spec";
import metadata from "./content.json";
import en from "@/i18n/messages/parts/yaml-tools.en.json";
import kh from "@/i18n/messages/parts/yaml-tools.kh.json";

export const both = (en: string, kh: string): DocText => ({ en, kh });

export const yamlCopy: Record<string, { name: DocText; description: DocText; group: string }> = metadata;

export function yamlField(option: Pick<YamlOption, "name">): DocText {
  const name = option.name as keyof typeof en.yamlTools.fields;
  if (!(name in en.yamlTools.fields) || !(name in kh.yamlTools.fields)) throw new Error(`Missing YAML field translation: ${name}`);
  return both(en.yamlTools.fields[name], kh.yamlTools.fields[name]);
}
