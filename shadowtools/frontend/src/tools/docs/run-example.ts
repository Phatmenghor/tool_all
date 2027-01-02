/* Runs one example through the tool's own engine, with the same values the Tool tab would use. */
import { isFieldHidden, withDefaults, type OptionValues } from "@/components/tools/options-form";
import type { OptionField, ToolDetail } from "@/features/categories";
import type { ClientTool, ClientToolOutput } from "@/tools/types";
import { inferShape } from "@/workspace/lib/infer";
import { exampleState, starterValues, storedExamples, type ToolExample } from "@/workspace/lib/examples";
import type { FamilyExample } from "@/workspace/lib/family-samples";
import { dataPlace } from "@/workspace/lib/server-backed";
import type { ToolScreen } from "@/workspace/lib/types";

const MAX_CASES = 6;
const TIMEOUT_MS = 15_000;

/** `auto` runs when the tab opens, `manual` on request (it sends data to the server), `file` needs the visitor's own file. */
export type RunMode = "auto" | "manual" | "file";

export interface ExampleCase {
  title: string;
  example: ToolExample;
  inputs: { label: string; code: string }[];
  settings: { label: string; value: string }[];
}

export interface ExamplePlan {
  mode: RunMode;
  cases: ExampleCase[];
}

interface PlanLabels {
  sample: string;
  defaults: string;
  input: string;
}

/** The examples of a tool: stored ones, else its built-in sample, else one run with the default settings. */
export function planExamples(
  detail: ToolDetail,
  engine: ClientTool,
  family: FamilyExample[],
  kh: boolean,
  labels: PlanLabels,
  screen?: ToolScreen,
): ExamplePlan {
  const shape = inferShape(detail, engine, screen);
  const needsFile = Boolean(shape.files && shape.files.min > 0);
  let mode: RunMode = needsFile ? "file" : dataPlace(detail.tool.slug) === "device" ? "auto" : "manual";
  const fields = detail.definition.options ?? [];

  let examples = storedExamples(detail, engine, family, kh);
  let fallbackTitle = labels.sample;
  if (examples.length === 0) {
    const starter = starterValues(detail, kh);
    if (Object.keys(starter).length > 0) examples = [{ label: "", text: "", options: starter }];
    // A form or generator has a real result with its defaults; a text box with nothing in it does not.
    else if (!needsFile && engine.hideTextInput && shape.inputs.length === 0) {
      examples = [{ label: "", text: "", options: {} }];
      fallbackTitle = labels.defaults;
    }
  }

  const inputNames = new Set(shape.inputs.flatMap((i) => (i.kind === "field" ? [i.field.name] : [])));
  const cases = examples.slice(0, MAX_CASES).map((example): ExampleCase => {
    const { text, values } = exampleState(detail, example);
    const filled = withDefaults(fields, values);
    // "public" mode asks our server to probe a live address: only ever on request.
    if (mode === "auto" && filled.mode === "public") mode = "manual";
    const inputs = shape.inputs
      .map((spec) => ({
        label: spec.kind === "text" ? labels.input : spec.field.label || spec.field.name,
        code: spec.kind === "text" ? text : String(filled[spec.field.name] ?? ""),
      }))
      .filter((i) => i.code.trim() !== "");
    const settings = fields
      .filter((f) => !inputNames.has(f.name) && !isFieldHidden(f, fields, filled))
      .map((f) => ({ label: f.label || f.name, value: shown(f, filled) }))
      .filter((s) => s.value !== "");
    return { title: example.label || fallbackTitle, example, inputs, settings };
  });
  return { mode, cases };
}

function shown(field: OptionField, values: OptionValues): string {
  const value = values[field.name];
  if (value === undefined || value === "") return "";
  return field.options?.find((o) => o.value === String(value))?.label ?? String(value);
}

/** The engine's real output for an example. Nothing is invented: a failure is thrown to the caller. */
export async function runExample(
  detail: ToolDetail,
  engine: ClientTool,
  example: ToolExample,
  signal?: AbortSignal,
): Promise<ClientToolOutput> {
  const { text, values } = exampleState(detail, example);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(engine.run({ text, options: withDefaults(detail.definition.options ?? [], values), files: [], signal })),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
