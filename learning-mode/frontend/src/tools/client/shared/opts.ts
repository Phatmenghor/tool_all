/* Port of shadowtools-worker/app/options.py (`Opts.str / num / int / bool`) and dev_common.text_in / R, shared by the
 * developer- and text-style tools that return text. */
import { ClientToolError, TextOut, optBool, type Options, type ReportData } from "./report";
import { pyDumps } from "./py";
import { runtimeT } from "@/i18n/runtime";
import { fieldText } from "./field-text";
import { humanize } from "../api/core/fields";

/** How an option is named in a message: "maxAge" -> "Max age", in the page language when the word is known. */
const optionName = (name: string) => {
  const english = humanize(name.replace(/_/g, " "));
  const shown = fieldText(english);
  // the lookup key ignores case; an English page keeps the sentence-case name
  return shown.toLowerCase() === english.toLowerCase() ? english : shown;
};

export const MAX_INPUT_CHARS = 1_000_000;
export const MAX_SMALL_CHARS = 20_000;

const PYFLOAT = /^[+-]?(?:(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?|inf(?:inity)?|nan)$/i;

export class Opts {
  constructor(readonly raw: Options) {}

  str(
    name: string,
    def: string | null = null,
    required = false,
    choices: readonly string[] | null = null,
    maxLen = 200_000,
  ): string | null {
    const v = this.raw[name];
    if (v === undefined || v === null || v === "") {
      if (required) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.shared.isRequired", { name: optionName(name) }));
      return def;
    }
    const s = typeof v === "boolean" ? (v ? "True" : "False") : String(v);
    if (s.length > maxLen)
      throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.isTooLong", { name: optionName(name) }));
    if (choices && !choices.includes(s))
      throw new ClientToolError(
        "INVALID_OPTION",
        runtimeT("engineErrors.shared.mustBeOneOf", { name: optionName(name), choices: choices.join(", ") }),
      );
    return s;
  }

  /** A numeric default guarantees a number back; without one the result may be null. */
  num(name: string, def: number, lo?: number | null, hi?: number | null, required?: boolean): number;
  num(name: string, def?: number | null, lo?: number | null, hi?: number | null, required?: boolean): number | null;
  num(name: string, def: number | null = null, lo: number | null = null, hi: number | null = null, required = false): number | null {
    const v = this.raw[name];
    if (v === undefined || v === null || v === "") {
      if (required) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.shared.isRequired", { name: optionName(name) }));
      return def;
    }
    let n: number;
    if (typeof v === "number") n = v;
    else if (typeof v === "boolean") n = v ? 1 : 0;
    else {
      const s = String(v).trim();
      if (!PYFLOAT.test(s))
        throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.mustBeANumber", { name: optionName(name) }));
      n = /nan/i.test(s) ? NaN : /inf/i.test(s) ? (s.startsWith("-") ? -Infinity : Infinity) : Number(s.replace(/_/g, ""));
    }
    if ((lo !== null && n < lo) || (hi !== null && n > hi))
      throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.mustBeBetweenAnd", { name: optionName(name), lo, hi }));
    return n;
  }

  int(name: string, def: number, lo?: number | null, hi?: number | null, required?: boolean): number;
  int(name: string, def?: number | null, lo?: number | null, hi?: number | null, required?: boolean): number | null;
  int(name: string, def: number | null = null, lo: number | null = null, hi: number | null = null, required = false): number | null {
    const n = this.num(name, def, lo, hi, required);
    return n === null ? null : Math.trunc(n);
  }

  bool(name: string, def = false): boolean {
    return optBool(this.raw, name, def);
  }

  choice<T extends string>(name: string, choices: readonly T[], def: T): T {
    return (this.str(name, def, false, choices) || def) as T;
  }
}

/** `dev_common.text_in`. */
export function textIn(o: Opts, name = "input", required = true, maxLen = MAX_INPUT_CHARS, label: string | null = null): string {
  const v = o.str(name, null, false, null, maxLen);
  if (v === null || (required && !v.trim())) {
    if (required) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.shared.pasteFirst", { text: label ?? "some text" }));
    return "";
  }
  if (v.includes("\x00")) throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.theTextContainsANull"));
  return v;
}

const MIMES: Record<string, string> = {
  json: "application/json",
  txt: "text/plain",
  xml: "application/xml",
  yaml: "application/yaml",
  toml: "application/toml",
  csv: "text/csv",
  html: "text/html",
  md: "text/markdown",
  css: "text/css",
  js: "text/javascript",
  ts: "text/plain",
  sql: "text/plain",
  svg: "image/svg+xml",
  png: "image/png",
  diff: "text/plain",
  pem: "application/x-pem-file",
  env: "text/plain",
  sh: "text/plain",
};
const mimeFor = (filename: string) => MIMES[filename.includes(".") ? filename.split(".").pop()!.toLowerCase() : "txt"] ?? "text/plain";

/** dev_common `R(text, filename, meta)`. */
export const R = (text: string, filename = "result.txt", meta: ReportData = {}, mime?: string) =>
  new TextOut(text, filename, mime ?? mimeFor(filename), meta);

/** dev_common.dump_json (Python json.dumps with ensure_ascii=False). */
export const dumpJson = (value: unknown, indent: number | string | null = 2, sortKeys = false) =>
  pyDumps(value, indent, sortKeys, indent === null);
