import type { ToolParams } from "./params";
/* Shared helper for all xkit-based client tools (port of shadowtools-worker/app/tools/xkit.py). */
import Decimal from "decimal.js";
import { ClientToolError, FileOut, TextOut, type ReportData, type ReportEngine } from "./report";
import { runtimeT } from "@/i18n/runtime";
import { fieldText } from "./field-text";

const MAX_TEXT = 2_000;
const MAX_AREA = 200_000;

export const xErr = (code: string, message: string) => new ClientToolError(code, message);

interface XOptionSpec {
  name: string;
  label: string;
  type: "number" | "select" | "boolean" | "text" | "textarea";
  default?: unknown;
  min?: number;
  max?: number;
  required?: boolean;
  options?: { value: string; label: string }[];
}

/** An option label in the page language when it is known; an English page keeps the label exactly as written. */
const shownLabel = (label: string) => {
  const shown = fieldText(label);
  return shown.toLowerCase() === label.toLowerCase() ? label : shown;
};
const cap = (s: string) => {
  const l = shownLabel(s);
  return l.slice(0, 1).toUpperCase() + l.slice(1);
};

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
          ? runtimeT("engineErrors.shared.mustBeBetweenAnd2", { label: cap(label), lo: spec.min, hi: spec.max })
          : runtimeT("engineErrors.shared.mustBeAtLeast", { label: cap(label), min: spec.min }),
      );
    }
    if (spec.max !== undefined && d.gt(spec.max)) {
      throw xErr(
        "INVALID_RANGE",
        spec.min !== undefined
          ? runtimeT("engineErrors.shared.mustBeBetweenAnd2", { label: cap(label), lo: spec.min, hi: spec.max })
          : runtimeT("engineErrors.shared.mustBeAtMost", { label: cap(label), max: spec.max }),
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
    throw xErr("EMPTY_INPUT", runtimeT("engineErrors.shared.pleaseFillIn", { label: shownLabel(label) }));
  return v;
}

function parseXkitOptions(specs: readonly XOptionSpec[], raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of specs) out[s.name] = parseOne(s, raw[s.name]);
  return out;
}

export function xkitEngine(
  categoryTools: readonly { slug: string; definition?: { options?: unknown[] } }[],
  handlers: Record<
    string,
    (
      p: ToolParams,
      files: File[],
      onProgress?: (percent: number, detail?: string) => void,
    ) => ReportData | TextOut | FileOut | Promise<ReportData | TextOut | FileOut>
  >,
): Record<string, ReportEngine> {
  const specsBySlug = Object.fromEntries(categoryTools.map((t) => [t.slug, (t.definition?.options ?? []) as XOptionSpec[]]));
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
