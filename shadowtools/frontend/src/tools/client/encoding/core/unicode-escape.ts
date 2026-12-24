/* Unicode escape / unescape for JavaScript, ES6, JSON, Python, C, CSS and hex-byte styles. */
import { LIMITS } from "./bytes";
import { ERR, fail } from "./errors";
import { findLoneSurrogate, decodeUtfStrict } from "./utf";
import { invisibleInfo } from "./unicode-props";

export const ESCAPE_FORMATS = ["js", "es6", "json", "python", "c", "css", "hex"] as const;
export type EscapeFormat = (typeof ESCAPE_FORMATS)[number];
export type EscapeScope = "non-ascii" | "all" | "non-printable";

const hx = (n: number, w: number, upper: boolean): string => {
  const s = n.toString(16).padStart(w, "0");
  return upper ? s.toUpperCase() : s;
};

const SHORT: Record<number, string> = { 8: "\\b", 9: "\\t", 10: "\\n", 12: "\\f", 13: "\\r" };

function escapeOne(cp: number, fmt: EscapeFormat, upper: boolean): string {
  if (cp === 0x5c) return "\\\\";
  switch (fmt) {
    case "css":
      return `\\${hx(cp, 1, upper)} `;
    case "hex": {
      return Array.from(new TextEncoder().encode(String.fromCodePoint(cp)), (b) => `\\x${hx(b, 2, upper)}`).join("");
    }
    case "es6":
      return SHORT[cp] ?? `\\u{${hx(cp, 1, upper)}}`;
    case "python":
    case "c":
      return SHORT[cp] ?? (cp > 0xffff ? `\\U${hx(cp, 8, upper)}` : `\\u${hx(cp, 4, upper)}`);
    default: {
      if (SHORT[cp]) return SHORT[cp];
      if (cp > 0xffff) {
        const v = cp - 0x10000;
        return `\\u${hx(0xd800 + (v >> 10), 4, upper)}\\u${hx(0xdc00 + (v & 0x3ff), 4, upper)}`;
      }
      return `\\u${hx(cp, 4, upper)}`;
    }
  }
}

/** Escapes text. Backslashes are always escaped so that the result can be unescaped again. */
export function escapeUnicode(text: string, fmt: EscapeFormat, scope: EscapeScope, upper: boolean): string {
  const out: string[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const lone = cp >= 0xd800 && cp <= 0xdfff;
    if (lone && (fmt === "hex" || fmt === "css")) {
      fail(
        "LONE_SURROGATE",
        ["A lone surrogate (U+{code}) cannot be written as {fmt} escapes.", "surrogate តែឯង (U+{code}) មិនអាចសរសេរជាការគេច {fmt} បានទេ។"],
        { code: hx(cp, 4, true), fmt },
      );
    }
    let need: boolean;
    if (cp === 0x5c) need = true;
    else if (scope === "all") need = true;
    else if (scope === "non-ascii") need = cp > 0x7e || cp < 0x20 || cp === 0x7f;
    else need = lone || cp < 0x20 || cp === 0x7f || invisibleInfo(cp, true) !== null;
    out.push(need ? escapeOne(cp, fmt, upper) : ch);
    if (out.length > LIMITS.inputChars * 2) fail("OUTPUT_TOO_LARGE", ERR.tooLarge, { limit: "output limit" });
  }
  return out.join("");
}

const SIMPLE: Record<EscapeFormat, string> = {
  js: "nrtbfv0\\\"'/",
  es6: "nrtbfv0\\\"'/",
  json: 'nrtbf\\"/',
  python: "nrtbfva0\\\"'",
  c: "nrtbfva0\\\"'?",
  hex: "\\",
  css: "",
};
const SIMPLE_VALUE: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", a: "\x07", "0": "\0" };

export interface UnescapeOptions {
  strict: boolean;
  allowLone: boolean;
}

const HEX = /^[0-9a-fA-F]+$/;

function bad(esc: string, pos: number, why: string): never {
  return fail(
    "BAD_ESCAPE",
    ["Malformed or unsupported escape {esc} at position {pos}: {why}.", "ការគេចមិនត្រឹមត្រូវ ឬមិនគាំទ្រ {esc} នៅទីតាំង {pos}៖ {why}។"],
    { esc: JSON.stringify(esc), pos: pos + 1, why },
  );
}

function hexRun(text: string, from: number, len: number): string | null {
  const s = text.slice(from, from + len);
  return s.length === len && HEX.test(s) ? s : null;
}

function checkScalar(cp: number, esc: string, pos: number, allowLone: boolean): void {
  if (cp > 0x10ffff) bad(esc, pos, "code point above U+10FFFF");
  if (!allowLone && cp >= 0xd800 && cp <= 0xdfff) bad(esc, pos, "surrogate code point (use a surrogate pair of two \\u escapes)");
}

/** Unescapes text. Strict mode (default) rejects malformed, truncated and unknown escapes with their position. */
export function unescapeUnicode(text: string, fmt: EscapeFormat, o: UnescapeOptions): string {
  const out: string[] = [];
  const n = text.length;
  let i = 0;
  const simple = SIMPLE[fmt];
  while (i < n) {
    const c = text[i];
    if (c !== "\\") {
      out.push(c);
      i++;
      continue;
    }
    if (i + 1 >= n) bad("\\", i, "a backslash at the end of the text");
    const e = text[i + 1];
    if (fmt === "css") {
      const m = /^[0-9a-fA-F]{1,6}/.exec(text.slice(i + 1, i + 7));
      if (m) {
        const cp = parseInt(m[0], 16);
        if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) bad(`\\${m[0]}`, i, "not a valid Unicode scalar value");
        out.push(String.fromCodePoint(cp));
        i += 1 + m[0].length;
        if (text.startsWith("\r\n", i)) i += 2;
        else if (/[ \t\n\f\r]/.test(text[i] ?? "")) i++;
      } else if (e === "\n") i += 2;
      else {
        out.push(e);
        i += 2;
      }
      continue;
    }
    if (e === "u") {
      if (text[i + 2] === "{" && (fmt === "js" || fmt === "es6")) {
        const end = text.indexOf("}", i + 3);
        const body = end < 0 ? "" : text.slice(i + 3, end);
        if (!body || body.length > 6 || !HEX.test(body)) bad(text.slice(i, i + 10), i, "expected \\u{1-6 hex digits}");
        const cp = parseInt(body, 16);
        checkScalar(cp, `\\u{${body}}`, i, o.allowLone);
        out.push(String.fromCodePoint(cp));
        i = end + 1;
        continue;
      }
      if (fmt === "hex") bad("\\u", i, "only \\xHH escapes are used in this style");
      const h = hexRun(text, i + 2, 4);
      if (!h) bad(text.slice(i, i + 6), i, "\\u needs exactly 4 hexadecimal digits");
      out.push(String.fromCharCode(parseInt(h, 16)));
      i += 6;
      continue;
    }
    if (e === "U" && (fmt === "python" || fmt === "c")) {
      const h = hexRun(text, i + 2, 8);
      if (!h) bad(text.slice(i, i + 10), i, "\\U needs exactly 8 hexadecimal digits");
      const cp = parseInt(h, 16);
      checkScalar(cp, `\\U${h}`, i, o.allowLone);
      out.push(String.fromCodePoint(cp));
      i += 10;
      continue;
    }
    if (e === "x" && fmt !== "json") {
      if (fmt === "hex") {
        const bytes: number[] = [];
        const start = i;
        while (text.startsWith("\\x", i)) {
          const h = hexRun(text, i + 2, 2);
          if (!h) bad(text.slice(i, i + 4), i, "\\x needs exactly 2 hexadecimal digits");
          bytes.push(parseInt(h, 16));
          i += 4;
        }
        try {
          out.push(decodeUtfStrict("utf-8", Uint8Array.from(bytes)));
        } catch {
          bad(text.slice(start, i), start, "the \\x bytes are not valid UTF-8");
        }
        continue;
      }
      const h = hexRun(text, i + 2, 2);
      if (!h) bad(text.slice(i, i + 4), i, "\\x needs exactly 2 hexadecimal digits");
      out.push(String.fromCharCode(parseInt(h, 16)));
      i += 4;
      continue;
    }
    if (simple.includes(e)) {
      if (e === "0" && /[0-9]/.test(text[i + 2] ?? "")) bad(text.slice(i, i + 3), i, "octal escapes are not supported");
      out.push(SIMPLE_VALUE[e] ?? e);
      i += 2;
      continue;
    }
    if (o.strict) bad(`\\${e}`, i, "unknown escape sequence for this style");
    out.push(c, e);
    i += 2;
  }
  const result = out.join("");
  if (!o.allowLone) {
    const at = findLoneSurrogate(result);
    if (at >= 0) {
      fail(
        "LONE_SURROGATE",
        [
          "The result contains a lone surrogate U+{code} at position {pos}: the escape is half of a surrogate pair.",
          "លទ្ធផលមាន surrogate តែឯង U+{code} នៅទីតាំង {pos}៖ ការគេចនេះជាពាក់កណ្តាលនៃគូ surrogate។",
        ],
        {
          code: hx(result.charCodeAt(at), 4, true),
          pos: at + 1,
        },
      );
    }
  }
  return result;
}
