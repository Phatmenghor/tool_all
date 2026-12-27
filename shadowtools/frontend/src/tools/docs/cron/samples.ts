/* Documentation samples and example output for Cron Tools. The clock is frozen at 2026-01-15 12:00:00 UTC while a sample runs. */
import { FileOut, TextOut, type EngineResult } from "@/tools/client/shared/report";
import { toEngine, type CronTool, type Sample } from "@/tools/client/cron/core/spec";
import { withFrozenNow } from "@/tools/client/cron/core/clock";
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

export async function runSample(tool: CronTool, sample: Sample): Promise<string> {
  const { text, options } = splitSample(sample);
  const input: ClientToolInput = { text, options };
  // "now" is frozen (core/clock.ts) so next-run and time-left outputs are reproducible.
  return withFrozenNow(async () => exampleOutput(await toEngine(tool)(input)));
}

/** The example code shown to readers: raw text for input-only samples, otherwise the option JSON. */
export function exampleCode(sample: Sample): string {
  const keys = Object.keys(sample);
  if (keys.length === 1 && keys[0] === "input") return String(sample.input);
  return JSON.stringify(sample, null, 2);
}
