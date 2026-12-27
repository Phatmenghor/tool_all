/* Shared helpers of the routing, protocol, code, reference and network URL tools (agent C). */
import { Opts } from "../../shared/opts";
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { LIMITS, fail } from "./errors";
import { defineTool, type Pair, type Sample, type UrlOption, type UrlTool } from "./spec";

/** True when the page shows Khmer. */
export const isKh = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";
/** The text of a bilingual pair in the page language. */
export const pick = (p: Pair): string => (isKh() ? p[1] : p[0]);

/** Throws a translated user error with a short technical detail. */
export const invalid = (detail: string): never => fail("cInvalid", { detail });
export const unsupported = (detail: string): never => fail("cUnsupported", { detail });

/** An option with its own bilingual description. */
export const opt = (name: string, type: UrlOption["type"], desc: Pair, extra: Partial<UrlOption> = {}): UrlOption => ({
  name,
  type,
  desc,
  ...extra,
});
export const selD = (name: string, values: readonly string[], def: string, desc: Pair): UrlOption => ({
  name,
  type: "select",
  default: def,
  desc,
  options: values.map((value) => ({ value })),
});
/** The text box option with a tool specific description. */
export const inputD = (desc: Pair, required = true): UrlOption => ({ name: "input", type: "textarea", required, desc });

/** One value per non-empty line, hostile-input safe. */
export function lines(text: string, max: number = LIMITS.maxItems, required = true): string[] {
  if (text.includes("\0")) invalid("NUL");
  const out: string[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > LIMITS.maxLine) fail("cLineTooLong", { max: LIMITS.maxLine });
    out.push(s);
    if (out.length > max) fail("cTooMany", { max });
  }
  if (required && out.length === 0) fail("cEmpty");
  return out;
}

/** Key=value lines (or `key: value`), later keys win. */
export function pairs(text: string): [string, string][] {
  return lines(text, 5000, false).map((l) => {
    const m = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(l);
    return m ? [m[1].trim(), m[2]] : [l, ""];
  });
}

export const maskSecret = (s: string): string => (s ? "***" : "");

/** Defines a tool with the pieces every module repeats. */
export interface Def {
  kh: string;
  ov: Pair;
  use: Pair;
  limit: Pair;
  options?: readonly UrlOption[];
  samples: readonly [Sample, Sample];
  related?: readonly string[];
  refs: readonly string[];
  input?: boolean;
  volatile?: boolean;
  sensitive?: boolean;
  verify?: string;
  run: UrlTool["run"];
}
/** Option defaults fill the options a caller left out (the workspace does the same in the UI). */
const withDefaults = (options: readonly UrlOption[], raw: Record<string, unknown>): Opts => {
  const merged: Record<string, unknown> = {};
  for (const o of options) if (o.default !== undefined) merged[o.name] = o.default;
  for (const [k, v] of Object.entries(raw)) if (v !== undefined) merged[k] = v;
  return new Opts(merged);
};

export const tool = (d: Def): UrlTool =>
  defineTool({
    nameKh: d.kh,
    overview: d.ov,
    use: d.use,
    limit: d.limit,
    options: d.options ?? [],
    input: d.input ?? false,
    samples: d.samples,
    related: d.related ?? [],
    refs: d.refs,
    ...(d.volatile ? { volatile: true } : {}),
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.verify ? { verify: d.verify } : {}),
    run: (o, text) => d.run(withDefaults(d.options ?? [], o.raw), text),
  });

export const mustStr = (o: Opts, name: string): string => o.str(name, null, true) as string;

export class CToolError extends ClientToolError {}
export const t = runtimeT;
