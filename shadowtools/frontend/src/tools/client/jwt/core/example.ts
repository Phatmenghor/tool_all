/* Deterministic string form of an engine result: what the docs show as "expected output" and what tests compare. */
import { FileOut, TextOut, type EngineResult } from "../../shared/report";

export async function exampleOutput(result: EngineResult): Promise<string> {
  if (result instanceof TextOut) return result.text.trimEnd();
  if (result instanceof FileOut)
    return JSON.stringify(
      { filename: result.filename, mime: result.blob.type || "application/octet-stream", ...(result.summary ?? {}) },
      null,
      2,
    );
  return JSON.stringify(result, null, 2);
}

/** The structure of a value with every scalar replaced by its type (and arrays by their first element): equal shapes mean equal structure. */
export function shapeOf(v: unknown): unknown {
  if (Array.isArray(v)) return v.length ? [shapeOf(v[0])] : [];
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, shapeOf(x)]));
  return v === null ? "null" : typeof v;
}

/** Shape of an example output string: JSON is compared structurally; other text by its line count bucket and first token pattern. */
export function shapeOfText(s: string): unknown {
  try {
    return shapeOf(JSON.parse(s));
  } catch {
    return s.split("\n").map((line) =>
      line
        .replace(/[A-Za-z0-9_-]{12,}/g, "X")
        .replace(/\d+/g, "0")
        .slice(0, 24),
    );
  }
}
