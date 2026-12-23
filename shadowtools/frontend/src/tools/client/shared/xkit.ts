import type { ToolParams } from "./params";
/* Shared helper for all xkit-based client tools (port of shadowtools-worker/app/tools/xkit.py). */
import Decimal from "decimal.js";
import { ClientToolError, FileOut, TextOut, type ReportData, type ReportEngine } from "./report";
import { runtimeT } from "@/i18n/runtime";

export const MAX_TEXT = 2_000;
export const MAX_AREA = 200_000;

export const xErr = (code: string, message: string) => new ClientToolError(code, message);

export interface XOptionSpec {
  name: string;
  label: string;
  type: "number" | "select" | "boolean" | "text" | "textarea";
  default?: unknown;
  min?: number;
  max?: number;
  required?: boolean;
  options?: { value: string; label: string }[];
}

const cap = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

function parseOne(spec: XOptionSpec, raw: unknown): unknown {
  const { type: t, label } = spec;
  const blank = raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "");
  if (t === "number") {
    if (blank) return spec.default;
    if (typeof raw === "boolean") throw xErr("INVALID_NUMBER", runtimeT("engineErrors.shared.mustBeANumber2", { label: cap(label) }));
    let d: Decimal;
    try {
      d = new Decimal(String(raw).trim().replace(/,/g, ""));
    } catch {
      throw xErr("INVALID_NUMBER", runtimeT("engineErrors.shared.mustBeANumberNot", { label: cap(label), raw: String(raw).slice(0, 20) }));
    }
    if (!d.isFinite()) throw xErr("INVALID_NUMBER", runtimeT("engineErrors.shared.mustBeAFiniteNumber", { label: cap(label) }));
    if (spec.min !== undefined && d.lt(spec.min)) {
      throw xErr(
        "INVALID_RANGE",
        spec.max !== undefined
          ? `${cap(label)} must be between ${spec.min} and ${spec.max}.`
          : `${cap(label)} must be at least ${spec.min}.`,
      );
    }
    if (spec.max !== undefined && d.gt(spec.max)) {
      throw xErr(
        "INVALID_RANGE",
        spec.min !== undefined
          ? `${cap(label)} must be between ${spec.min} and ${spec.max}.`
          : `${cap(label)} must be at most ${spec.max}.`,
      );
    }
    const isIntSpec =
      typeof spec.default === "number" &&
      Number.isInteger(spec.default) &&
      (spec.min === undefined || Number.isInteger(spec.min)) &&
      (spec.max === undefined || Number.isInteger(spec.max));
    if (isIntSpec) {
      if (!d.isInteger()) throw xErr("INVALID_NUMBER", runtimeT("engineErrors.shared.mustBeAWholeNumber", { label: cap(label) }));
      return d.toNumber();
    }
    return d.toNumber();
  }
  if (t === "select") {
    if (blank) return spec.default;
    const v = String(raw);
    const allowed = (spec.options ?? []).map((c) => c.value);
    if (!allowed.includes(v))
      throw xErr("INVALID_OPTION", runtimeT("engineErrors.shared.mustBeOneOf2", { label: cap(label), allowed: allowed.join(", ") }));
    return v;
  }
  if (t === "boolean") {
    if (raw === undefined || raw === null) return spec.default ?? false;
    if (typeof raw === "string") return ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase());
    return Boolean(raw);
  }
  if (raw === undefined || raw === null) return spec.default ?? "";
  const v = String(raw);
  const maxLen = t === "textarea" ? MAX_AREA : MAX_TEXT;
  if (v.length > maxLen)
    throw xErr("TEXT_TOO_LONG", runtimeT("engineErrors.shared.isTooLongAtMost", { label: cap(label), US: maxLen.toLocaleString("en-US") }));
  if (t === "textarea" && spec.required && v.trim() === "")
    throw xErr("EMPTY_INPUT", runtimeT("engineErrors.shared.pleaseFillIn", { label }));
  return v;
}

export function parseXkitOptions(specs: readonly XOptionSpec[], raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of specs) out[s.name] = parseOne(s, raw[s.name]);
  return out;
}

export function linesOf(s: string, capLines = 5000, keepBlank = false): string[] {
  const raw = String(s)
    .split("\n")
    .map((ln) => ln.replace(/\r$/, ""));
  const out = keepBlank ? raw : raw.map((ln) => ln.trim()).filter(Boolean);
  if (out.length > capLines)
    throw xErr("TOO_MANY_LINES", runtimeT("engineErrors.shared.tooManyLinesAtMost", { US: capLines.toLocaleString("en-US") }));
  return out;
}

export function xkitEngine(
  catalogTools: readonly { slug: string; definition?: { options?: unknown[] } }[],
  handlers: Record<
    string,
    (
      p: ToolParams,
      files: File[],
      onProgress?: (percent: number, detail?: string) => void,
    ) => ReportData | TextOut | FileOut | Promise<ReportData | TextOut | FileOut>
  >,
): Record<string, ReportEngine> {
  const specsBySlug = Object.fromEntries(catalogTools.map((t) => [t.slug, (t.definition?.options ?? []) as XOptionSpec[]]));
  return Object.fromEntries(
    Object.entries(handlers)
      .filter(([slug]) => slug in specsBySlug)
      .map(([slug, fn]) => [
        slug,
        async (input) => {
          const specs = specsBySlug[slug] ?? [];
          const p = parseXkitOptions(specs, input.options);
          for (const k of ["offset_x", "offset_y", "apply_to", "target_index"]) {
            if (input.options[k] !== undefined && p[k] === undefined) p[k] = input.options[k];
          }
          return fn(p, input.files ?? [], input.onProgress);
        },
      ]),
  );
}
