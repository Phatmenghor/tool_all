/* Runs one documented sample through a JWT engine and serialises the result the way the docs show it. */
import { exampleOutput, shapeOfText } from "@/tools/client/jwt/core/example";
import type { JwtTool, SampleValues } from "@/tools/client/jwt/core/spec";

export { shapeOfText };

/** Deterministic string output of a sample (random tools differ per run: compare their shape instead). */
export async function runSample(tool: JwtTool, sample: SampleValues): Promise<string> {
  return exampleOutput(await tool.run({ text: "", options: sample, files: [] }));
}
