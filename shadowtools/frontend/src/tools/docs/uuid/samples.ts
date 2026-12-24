/* Documentation samples and deterministic example output for UUID & ID tools. */
import { withDeterministicEnv } from "@/tools/client/uuid/core/env";
import { FileOut, TextOut, type EngineResult } from "@/tools/client/shared/report";
import type { IdTool, Sample } from "@/tools/client/uuid/core/spec";
import type { ClientToolInput } from "@/tools/types";
import { toEngine } from "@/tools/client/uuid/core/spec";

/** Splits a sample into the text-box input and the option values. */
export function splitSample(sample: Sample): { text: string; options: Record<string, unknown> } {
  const { input, ...rest } = sample;
  return { text: input === undefined ? "" : String(input), options: { ...rest, ...(input === undefined ? {} : { input: String(input) }) } };
}

/** Stable string form of an engine result, as shown under documentation examples. */
export function exampleOutput(result: EngineResult): string {
  if (result instanceof TextOut) return result.text.trimEnd();
  if (result instanceof FileOut)
    return JSON.stringify({ filename: result.filename, mime: result.blob.type, ...(result.summary ?? {}) }, null, 2);
  return JSON.stringify(result, null, 2);
}

/** Runs one documentation sample with the fixed clock and a seeded random source (real runs use secure randomness). */
export async function runSample(tool: IdTool, sample: Sample): Promise<string> {
  const { text, options } = splitSample(sample);
  const input: ClientToolInput = { text, options };
  return withDeterministicEnv(async () => exampleOutput(await toEngine(tool)(input)));
}

/** The example code shown to readers: raw text for input-only samples, otherwise the option JSON. */
export function exampleCode(sample: Sample): string {
  const keys = Object.keys(sample);
  if (keys.length === 1 && keys[0] === "input") return String(sample.input);
  return JSON.stringify(sample, null, 2);
}
