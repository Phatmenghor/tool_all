/* The one list of sample inputs of a tool, shared by the workspace's "Try an example" and the Examples tab. */
import type { OptionValues } from "@/components/tools/options-form";
import type { ToolDetail } from "@/features/categories";
import type { ClientTool } from "@/tools/types";
import { SAMPLES } from "../screens/calc-units-color-qr/family-input";
import { exampleOptions } from "./example-values";
import type { FamilyExample } from "./family-samples";
import { mergeDefaults } from "./options";

export interface ToolExample {
  label: string;
  text: string;
  options?: Record<string, unknown>;
}

/** Examples stored with the tool, else the engine's own, else the family's documentation fixtures. */
export function storedExamples(detail: ToolDetail, engine: ClientTool, family: FamilyExample[], kh: boolean): ToolExample[] {
  const db = (detail.definition.workspace?.examples ?? []).filter((e) => e && (e.text || e.options));
  if (db.length > 0)
    return db.map((e) => ({
      label: (kh && e.labelKh?.trim() ? e.labelKh : e.label) || e.label,
      text: e.text,
      options: e.options as Record<string, unknown> | undefined,
    }));
  const own = (engine.examples ?? []) as ToolExample[];
  return own.length > 0 ? own : family;
}

/** Starter values taken from the fields' own example texts, for tools without a stored example. */
export function starterValues(detail: ToolDetail, kh: boolean): OptionValues {
  // Starter values for generators whose fields have no example of their own (vCard, Wi-Fi, barcode).
  const patch: OptionValues = { ...SAMPLES[detail.tool.slug] };
  for (const f of detail.definition.options ?? []) {
    const ex = kh && f.exampleKh?.trim() ? f.exampleKh : f.example;
    if (ex !== undefined && (f.type === "textarea" || f.type === "text" || f.type === "password")) patch[f.name] = ex;
  }
  // A tool that can read pasted evidence or probe a live site: the sample is pasted text, so read it on the device.
  const local = detail.definition.options?.some((f) => f.name === "mode" && f.options?.some((o) => o.value === "local"));
  if (local && patch.input !== undefined) patch.mode = "local";
  return patch;
}

/** The text and option values an example fills in, exactly as the Tool tab applies it. */
export function exampleState(detail: ToolDetail, example: ToolExample): { text: string; values: OptionValues } {
  const fields = detail.definition.options ?? [];
  return { text: example.text, values: mergeDefaults(fields, exampleOptions(fields, detail.presetOptions, example)) };
}
