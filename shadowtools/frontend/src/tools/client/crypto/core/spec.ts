/* Typed option specs and builders shared by all crypto tools. Every tool = options + one async engine returning a report object. */
import { Opts } from "../../shared/opts";
import type { EngineResult, ReportEngine, ReportData } from "../../shared/report";
import {
  IN_ENCODINGS,
  OUT_ENCODINGS,
  parseBytes,
  type Bytes,
  type InEnc,
  type OutEnc,
} from "./bytes";
import { fail } from "./errors";

export interface COption {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "password" | "select";
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  options?: readonly { value: string; label?: string }[];
}

/** Status of an algorithm for the UI notice: modern default, legacy compatibility only, or broken (education only). */
export type Strength = "modern" | "legacy" | "broken" | "educational";

export interface CTool {
  files?: { label: string; accept: string[]; min: number; max: number };
  options: readonly COption[];
  run: ReportEngine;
  strength?: Strength;
}

export const sel = (name: string, values: readonly string[], def?: string): COption => ({
  name,
  type: "select",
  default: def ?? values[0],
  options: values.map((value) => ({ value })),
});
export const text = (name: string, def?: string, required = false): COption => ({ name, type: "text", ...(def !== undefined ? { default: def } : {}), required });
export const area = (name = "input", required = true): COption => ({ name, type: "textarea", required });
export const num = (name: string, def: number, min: number, max: number): COption => ({ name, type: "number", default: def, min, max });
export const bool = (name: string, def = false): COption => ({ name, type: "boolean", default: def });
export const pass = (name = "password", required = true): COption => ({ name, type: "password", required });

export const inputEnc = sel("inputEncoding", IN_ENCODINGS);
export const outputEnc = sel("outputEncoding", OUT_ENCODINGS);
export const keyEnc = sel("keyEncoding", ["hex", "utf8", "base64", "base64url"]);

/** Builds a tool whose engine receives parsed options; the editor text (if any) is exposed as `input`. */
export function tool(
  options: readonly COption[],
  run: (o: Opts, ctx: { text: string; files: File[] }) => EngineResult | Promise<EngineResult>,
  extra: Partial<CTool> = {},
): CTool {
  return {
    options,
    ...extra,
    run: ({ options: raw, text: t, files }) => run(new Opts(raw), { text: t, files: files ?? [] }),
  };
}

/** Reads the `input` text option, falling back to the editor text. */
export function readInput(o: Opts, ctx: { text: string }, name = "input", required = true): string {
  const v = ctx.text || o.str(name, "") || "";
  if (required && v === "") fail("inputRequired");
  return v;
}

export function bytesIn(o: Opts, ctx: { text: string }, name = "input", encName = "inputEncoding", required = true): Bytes {
  const raw = name === "input" ? readInput(o, ctx, name, required) : (o.str(name, "") ?? "");
  if (required && raw === "" && name !== "input") fail("fieldRequired", { field: name });
  return parseBytes(raw, o.choice<InEnc>(encName, IN_ENCODINGS, "utf8"), name);
}

export function keyBytes(o: Opts, name = "key", encName = "keyEncoding", def: InEnc = "hex"): Bytes {
  const raw = o.str(name, "") ?? "";
  if (raw === "") fail("fieldRequired", { field: name });
  return parseBytes(raw, o.choice<InEnc>(encName, ["utf8", "hex", "base64", "base64url"] as const, def), name);
}

export const outEnc = (o: Opts, name = "outputEncoding"): OutEnc => o.choice<OutEnc>(name, OUT_ENCODINGS, "hex");

export function expectLen(b: Uint8Array, allowed: readonly number[], field: string): void {
  if (!allowed.includes(b.length)) fail("badLength", { field, expected: allowed.join(" or "), got: b.length });
}

export type Report = ReportData;
