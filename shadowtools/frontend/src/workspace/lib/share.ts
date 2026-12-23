/* Share links: a small, safe snapshot of a tool's options and text inputs in the URL hash-free query (?s=). Never files, never secrets. */
import type { OptionField } from "@/features/catalogs";
import type { OptionValues } from "@/components/tools/options-form";
import { isSensitiveField } from "./sensitive";

/** The whole encoded snapshot may not be longer than this, so links stay shareable in chat apps. */
export const SHARE_MAX_CHARS = 3000;
export const SHARE_PARAM = "s";

export interface SharePayload {
  /** Option values that differ from the default (never textarea or secret fields). */
  o?: Record<string, string | number | boolean>;
  /** Text inputs, keyed by input id ("text" or "field:<name>"). */
  i?: Record<string, string>;
}

const b64 = {
  enc: (s: string) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(s)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, ""),
  dec: (s: string) => {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  },
};

export interface EncodeResult {
  param: string;
  /** True when the inputs were left out because the link would be too long. */
  inputsDropped: boolean;
}

/** Encodes a tool's options into a share link value. */
export function encodeShare(
  fields: OptionField[],
  values: OptionValues,
  inputs: Record<string, string>,
  opts: { allowInputs: boolean },
): EncodeResult {
  const o: Record<string, string | number | boolean> = {};
  for (const f of fields) {
    if (f.type === "textarea" || isSensitiveField(f)) continue;
    const v = values[f.name];
    if (v === undefined || v === "" || v === f.default) continue;
    o[f.name] = v;
  }
  const i: Record<string, string> = {};
  if (opts.allowInputs) for (const [k, v] of Object.entries(inputs)) if (v.trim()) i[k] = v;

  const build = (p: SharePayload) => b64.enc(JSON.stringify(p));
  const full: SharePayload = {};
  if (Object.keys(o).length) full.o = o;
  if (Object.keys(i).length) full.i = i;
  let param = build(full);
  if (param.length <= SHARE_MAX_CHARS) return { param, inputsDropped: false };
  // too long: keep the options, drop the inputs
  param = build(Object.keys(o).length ? { o } : {});
  return { param, inputsDropped: true };
}

/** Reads a share parameter back. Anything unexpected is ignored; values are checked against the tool's own fields. */
export function decodeShare(
  param: string | null | undefined,
  fields: OptionField[],
  inputIds: string[],
): { values: OptionValues; inputs: Record<string, string> } {
  const out = { values: {} as OptionValues, inputs: {} as Record<string, string> };
  if (!param || param.length > SHARE_MAX_CHARS * 2) return out;
  let data: unknown;
  try {
    data = JSON.parse(b64.dec(param));
  } catch {
    return out;
  }
  if (!data || typeof data !== "object") return out;
  const { o, i } = data as SharePayload;
  if (o && typeof o === "object") {
    for (const f of fields) {
      if (f.type === "textarea" || isSensitiveField(f)) continue;
      const v = (o as Record<string, unknown>)[f.name];
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        if (f.type === "select" && !(f.options ?? []).some((x) => x.value === String(v))) continue;
        out.values[f.name] = v;
      }
    }
  }
  if (i && typeof i === "object") {
    for (const id of inputIds) {
      const v = (i as Record<string, unknown>)[id];
      if (typeof v === "string") out.inputs[id] = v.slice(0, SHARE_MAX_CHARS * 4);
    }
  }
  return out;
}

/** The full link for the current page. */
export function shareUrl(param: string): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  if (param) url.searchParams.set(SHARE_PARAM, param);
  return url.toString();
}
