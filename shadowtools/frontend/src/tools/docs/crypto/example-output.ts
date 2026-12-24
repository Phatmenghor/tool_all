/* Runs one documented crypto sample through an engine and serialises the result the way the docs show it. */
import { FileOut, TextOut, type EngineResult } from "@/tools/client/shared/report";
import type { ClientToolInput } from "@/tools/types";
import type { CSample } from "@/tools/client/crypto/samples/build";

/** Builds the engine input of a sample: text in `input`, options merged, optional embedded file. */
export function sampleInput(sample: CSample): ClientToolInput {
  const options: Record<string, unknown> = { ...(sample.input !== undefined ? { input: sample.input } : {}), ...sample.options };
  const files = sample.file
    ? [sample.file, ...(sample.additionalFiles ?? [])].map(
        (file) => new File([Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))], file.name, { type: file.type ?? "" }),
      )
    : undefined;
  return { text: "", options, ...(files ? { files } : {}) };
}

/** Deterministic string form of a result (text as is, files as a small JSON summary, reports as pretty JSON). */
export function cryptoExampleOutput(result: EngineResult): string {
  if (result instanceof TextOut) return result.text.trimEnd();
  if (result instanceof FileOut)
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
  return JSON.stringify(result, null, 2);
}

/** Keys-only skeleton of an output, used to compare examples whose values are random by design (key generators, salts, nonces). */
export function outputShape(value: unknown): unknown {
  if (Array.isArray(value)) return value.length ? [outputShape(value[0])] : [];
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, outputShape(v)]));
  return typeof value;
}
