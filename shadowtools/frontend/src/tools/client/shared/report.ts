import { localizeEngineMessage } from "@/i18n/engine-message";
/* Shared output + error helpers for every table-driven CLIENT_SIDE engine.
 * Engines mirror the Python worker contract: a flat JSON report (summary values first, then breakdown tables),
 * returned as `json` for the in-page KeyValueReport and as a downloadable `<slug>.json` file. */
import type { ClientBatchItem, ClientToolInput, ClientToolOutput } from "@/tools/types";
import { runtimeT } from "@/i18n/runtime";

/** A user-facing problem with the input (same codes/messages as the Python worker's ToolError). */
export class ClientToolError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(localizeEngineMessage(message));
    this.name = "ClientToolError";
    this.code = code;
  }
}

export type Options = Record<string, unknown>;
export type ReportData = Record<string, unknown>;

/** A plain-text / code result (the worker's `text_result`): shown in the output box and downloadable. */
export class TextOut {
  constructor(
    readonly text: string,
    readonly filename: string,
    readonly mime = "text/plain",
    readonly meta: ReportData = {},
    readonly batchItems?: ClientBatchItem[],
  ) {}
}

/** A binary result (image, PDF, ZIP, font, …): previewed when possible and downloadable. */
export class FileOut {
  constructor(
    readonly blob: Blob,
    readonly filename: string,
    readonly summary?: ReportData,
    readonly batchItems?: ClientBatchItem[],
  ) {}
}

export type EngineResult = ReportData | TextOut | FileOut;
/** One table-driven engine: options (and optional text/files) in, a JSON report, text or file out. */
export type ReportEngine = (input: ClientToolInput) => EngineResult | Promise<EngineResult>;

function hasNonFinite(v: unknown): boolean {
  return typeof v === "number" && !Number.isFinite(v);
}

/** Turn any engine result into what ClientToolWorkspace shows. */
export function toOutput(slug: string, r: EngineResult): ClientToolOutput {
  if (r instanceof TextOut) {
    const stats = Object.entries(r.meta)
      .filter(([, v]) => typeof v === "string" || typeof v === "number" || typeof v === "boolean")
      .map(([k, v]) => ({
        label: k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
        value: typeof v === "boolean" ? (v ? "yes" : "no") : (v as string | number),
      }));
    return {
      text: r.text,
      file: { name: r.filename, content: r.text, mime: r.mime },
      stats,
      meta: r.meta,
      ...(r.batchItems ? { items: r.batchItems } : {}),
    };
  }
  if (r instanceof FileOut) {
    const out: ClientToolOutput = {
      file: { name: r.filename, content: r.blob, mime: r.blob.type || "application/octet-stream" },
      ...(r.batchItems ? { items: r.batchItems } : {}),
    };
    if (r.summary) out.json = r.summary;
    return out;
  }
  return report(slug, r);
}

/** Wrap a report the way the worker's `cc.report` / `fc.json_result` does. */
function report(slug: string, data: ReportData): ClientToolOutput {
  if (Object.values(data).some(hasNonFinite)) {
    throw new ClientToolError("NUMBER_TOO_LARGE", runtimeT("engineErrors.shared.theAnswerIsTooLarge"));
  }
  const text = JSON.stringify(data, null, 2);
  return { json: data, text, file: { name: `${slug}.json`, content: text, mime: "application/json" } };
}

/** `Opts.str`: undefined / null / "" fall back to the default; values are stringified and length-checked. */
export function optStr(o: Options, name: string, def: string | null = null, maxLen = 200_000): string | null {
  const v = o[name];
  if (v === undefined || v === null || v === "") return def;
  const s = String(v);
  if (s.length > maxLen) throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.isTooLong", { name }));
  return s;
}

/** `Opts.bool`: "1" / "true" / "yes" / "on" (any case) are true. */
export function optBool(o: Options, name: string, def = false): boolean {
  const v = o[name] ?? def;
  if (typeof v === "string") return ["1", "true", "yes", "on"].includes(v.toLowerCase());
  return Boolean(v);
}

/** `cc.choice`: an option restricted to a fixed list of values. */
export function choice<T extends string>(o: Options, name: string, choices: readonly T[], def: T): T {
  const v = optStr(o, name, def) ?? def;
  if (!(choices as readonly string[]).includes(v)) {
    throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.mustBeOneOf", { name, choices: choices.join(", ") }));
  }
  return v as T;
}

/** Tools in these categories take no uploaded files. */
export function noFiles(files?: File[]): void {
  if (files && files.length > 0) throw new ClientToolError("WRONG_FILE_COUNT", runtimeT("engineErrors.shared.thisToolDoesNotTake"));
}

/** Keeps only the curated slugs from an engine table so exported keys match CLIENT_CATEGORY_SLUGS. */
export function pickSlugs<T>(map: Record<string, T>, allow: readonly string[]): Record<string, T> {
  const keep = new Set(allow);
  return Object.fromEntries(Object.entries(map).filter(([k]) => keep.has(k)));
}
