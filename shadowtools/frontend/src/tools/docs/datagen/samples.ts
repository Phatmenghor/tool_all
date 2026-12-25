/* Documentation samples and deterministic example output for Data Generators. Every tool is seeded and uses a fixed anchor date, so outputs are stable. */
import { FileOut, TextOut, type EngineResult } from "@/tools/client/shared/report";
import { toEngine, type DgTool, type Sample } from "@/tools/client/datagen/core/spec";
import type { ClientToolInput } from "@/tools/types";

/** Splits a sample into the text-box input and the option values. */
export function splitSample(sample: Sample): { text: string; options: Record<string, unknown> } {
  const { input, ...rest } = sample;
  return { text: input === undefined ? "" : String(input), options: { ...rest, ...(input === undefined ? {} : { input: String(input) }) } };
}

const MAX = 1800;

/** Stable string form of an engine result, shown under documentation examples (long text is cut with a marker). */
export function exampleOutput(result: EngineResult): string {
  if (result instanceof TextOut) {
    const t = result.text.trimEnd();
    return t.length > MAX ? `${t.slice(0, MAX)}\n...` : t;
  }
  if (result instanceof FileOut)
    return JSON.stringify({ filename: result.filename, mime: result.blob.type, ...(result.summary ?? {}) }, null, 2);
  return JSON.stringify(result, null, 2);
}

export async function runSample(tool: DgTool, sample: Sample): Promise<string> {
  const { text, options } = splitSample(sample);
  const input: ClientToolInput = { text, options };
  return exampleOutput(await toEngine(tool)(input));
}

/** The example code shown to readers: raw text for input-only samples, otherwise the option JSON. */
export function exampleCode(sample: Sample): string {
  const keys = Object.keys(sample);
  if (keys.length === 1 && keys[0] === "input") return String(sample.input);
  return JSON.stringify(sample, null, 2);
}
