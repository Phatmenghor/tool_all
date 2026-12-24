/* PEM armor (RFC 7468) parsing and writing, shared by the PEM, DER and certificate tools. */
import { LIMITS, fromHex, wrapLines } from "./bytes";
import { decodeBase, encodeBase } from "./base-codecs";
import { fail } from "./errors";

export interface PemBlock {
  label: string;
  bytes: Uint8Array;
  headers: Record<string, string>;
  encrypted: boolean;
  isPrivateKey: boolean;
}

const BLOCK = /-----BEGIN ([A-Z0-9][A-Z0-9 #-]{0,63})-----([\s\S]*?)-----END ([A-Z0-9][A-Z0-9 #-]{0,63})-----/g;

/** Finds every armored block; strict mode requires matching labels, 64-column lines (except the last) and no stray text. */
export function parsePem(text: string, strict = false): PemBlock[] {
  const out: PemBlock[] = [];
  let last = 0;
  for (const m of text.matchAll(BLOCK)) {
    if (m[1] !== m[3])
      fail("PEM_LABEL", ["BEGIN label {a} does not match END label {b}.", "ស្លាក BEGIN {a} មិនត្រូវនឹងស្លាក END {b} ទេ។"], { a: m[1], b: m[3] });
    if (strict && text.slice(last, m.index).trim())
      fail("PEM_STRAY", ["Strict mode: text outside the PEM block.", "ពេលតឹងរឹង៖ មានអត្ថបទនៅក្រៅប្លុក PEM។"]);
    last = (m.index ?? 0) + m[0].length;
    const lines = m[2].split(/\r?\n/).map((l) => l.trim());
    const headers: Record<string, string> = {};
    const body: string[] = [];
    let inHeaders = true;
    for (const l of lines) {
      if (!l) {
        if (Object.keys(headers).length) inHeaders = false;
        continue;
      }
      const h = inHeaders ? /^([A-Za-z-]+):\s*(.*)$/.exec(l) : null;
      if (h) headers[h[1]] = h[2];
      else {
        inHeaders = false;
        body.push(l);
      }
    }
    if (strict) {
      const bad = body.slice(0, -1).findIndex((l) => l.length !== 64);
      if (bad >= 0 || (body.length && body[body.length - 1].length > 64))
        fail("PEM_WIDTH", [
          "Strict mode: base64 lines must be exactly 64 characters (RFC 7468).",
          "ពេលតឹងរឹង៖ បន្ទាត់ base64 ត្រូវមាន 64 តួអក្សរពិតប្រាកដ (RFC 7468)។",
        ]);
    }
    const b64 = body.join("");
    if (b64.length > LIMITS.inputChars) fail("INPUT_TOO_LARGE", ["The PEM block is too large.", "ប្លុក PEM ធំពេក។"]);
    const bytes = decodeBase("base64", b64, { strict: true, padding: true });
    out.push({
      label: m[1],
      bytes,
      headers,
      encrypted: /ENCRYPTED/.test(m[1]) || headers["Proc-Type"]?.includes("ENCRYPTED") === true,
      isPrivateKey: /PRIVATE KEY/.test(m[1]),
    });
  }
  if (strict && text.slice(last).trim() && out.length)
    fail("PEM_STRAY", ["Strict mode: text outside the PEM block.", "ពេលតឹងរឹង៖ មានអត្ថបទនៅក្រៅប្លុក PEM។"]);
  return out;
}

export function writePem(label: string, bytes: Uint8Array, eol = "\n"): string {
  const clean = label.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9 #-]{0,63}$/.test(clean))
    fail("PEM_LABEL", ["Invalid PEM label {label}.", "ស្លាក PEM មិនត្រឹមត្រូវ {label}។"], { label });
  return `-----BEGIN ${clean}-----${eol}${wrapLines(encodeBase("base64", bytes), 64, eol)}${eol}-----END ${clean}-----${eol}`;
}

/** Strips PEM armor from text when present; otherwise treats the input as bare Base64 or hex. */
export function derFromAny(text: string): { bytes: Uint8Array; label?: string } {
  const blocks = text.includes("-----BEGIN") ? parsePem(text) : [];
  if (blocks.length) return { bytes: blocks[0].bytes, label: blocks[0].label };
  const t = text.trim();
  const hex = t.replace(/[\s:]/g, "");
  if (hex.length > 0 && hex.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(hex)) return { bytes: fromHex(hex) };
  return { bytes: decodeBase("base64", t.replace(/\s+/g, ""), { strict: false }) };
}
