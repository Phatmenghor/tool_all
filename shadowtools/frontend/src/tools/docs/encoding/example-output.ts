/* Runs one documented sample through an Encoding engine and serialises the result the way the docs show it. */
import { FileOut, TextOut, type EngineResult } from "@/tools/client/shared/report";
import type { ClientToolInput } from "@/tools/types";
import type { EncSample } from "@/tools/client/encoding/core/spec";

/** Builds the engine input of a sample: text in `input`, options merged, optional embedded file. */
export function sampleInput(sample: EncSample): ClientToolInput {
  const options: Record<string, unknown> = { ...(sample.input !== undefined ? { input: sample.input } : {}), ...(sample.options ?? {}) };
  const files = sample.file
    ? [new File([Uint8Array.from(atob(sample.file.base64), (c) => c.charCodeAt(0))], sample.file.name, { type: sample.file.type ?? "" })]
    : undefined;
  return { text: sample.input ?? "", options, ...(files ? { files } : {}) };
}

/** Deterministic string form of a result (text as is, files as a small JSON summary, reports as pretty JSON). */
export function encodingExampleOutput(result: EngineResult): string {
  if (result instanceof TextOut) return result.text.trimEnd();
  if (result instanceof FileOut) {
    return JSON.stringify(
      {
        filename: result.filename,
        mime: result.blob.type || "application/octet-stream",
        bytes: result.blob.size,
        ...(result.summary ?? {}),
      },
      null,
      2,
    );
  }
  return JSON.stringify(result, null, 2);
}
