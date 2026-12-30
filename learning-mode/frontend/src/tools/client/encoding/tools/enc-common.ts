/* Small helpers shared by the base, URL, HTML and text-alternative tool files. */
import type { Opts } from "../../shared/opts";
import { checkBytes } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import { BYTE_FORMATS, formatBytes, parseBytes, type ByteFormat } from "../core/io";
import { sel, type EncOption } from "../core/spec";

export const modeOpt: EncOption = sel("mode", ["encode", "decode"], "encode");

export const inputFormatOpt = (): EncOption =>
  sel("inputFormat", BYTE_FORMATS, "utf8", [
    "How the input is read as bytes when encoding (utf8 = normal text, hex, base64, binary ...).",
    "របៀបអានទិន្នន័យបញ្ចូលជាបៃពេលអ៊ិនកូដ (utf8 = អត្ថបទធម្មតា, hex, base64, binary ...)។",
  ]);

export const outputFormatOpt = (): EncOption =>
  sel("outputFormat", BYTE_FORMATS, "utf8", [
    "How the decoded bytes are written (utf8 text, hex, base64 ...). Choose hex for binary data.",
    "របៀបសរសេរបៃដែលបានឌីកូដ (អត្ថបទ utf8, hex, base64 ...)។ ជ្រើស hex សម្រាប់ទិន្នន័យគោលពីរ។",
  ]);

/** Index of the first lone surrogate (or -1). */
export function loneSurrogateAt(s: string): number {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const n = s.charCodeAt(i + 1);
      if (n >= 0xdc00 && n <= 0xdfff) i++;
      else return i;
    } else if (c >= 0xdc00 && c <= 0xdfff) return i;
  }
  return -1;
}

export function assertWellFormed(s: string): void {
  const i = loneSurrogateAt(s);
  if (i >= 0) {
    fail(
      "LONE_SURROGATE",
      [
        "The text contains a lone surrogate (U+{code}) at position {pos}, which cannot be encoded.",
        "អត្ថបទមានតួ surrogate តែឯង (U+{code}) នៅទីតាំង {pos} ដែលមិនអាចអ៊ិនកូដបាន។",
      ],
      { code: s.charCodeAt(i).toString(16).toUpperCase(), pos: i + 1 },
    );
  }
}

/** Reads the `inputFormat` option (default utf8) and returns the bytes of `text`. */
export function readBytes(text: string, o: Opts, name = "inputFormat"): Uint8Array {
  const fmt = o.choice(name, BYTE_FORMATS, "utf8");
  if (fmt === "utf8") assertWellFormed(text);
  const bytes = parseBytes(text, fmt);
  checkBytes(bytes.length);
  return bytes;
}

/** Writes bytes with the `outputFormat` option (default utf8, strict). */
export function writeBytes(bytes: Uint8Array, o: Opts, name = "outputFormat"): string {
  const fmt: ByteFormat = o.choice(name, BYTE_FORMATS, "utf8");
  return formatBytes(bytes, fmt, { sep: fmt === "hex" ? "none" : " " });
}

/** Code points of a string; lone surrogates are rejected. */
export function wellFormedCodePoints(s: string): number[] {
  assertWellFormed(s);
  return Array.from(s, (c) => c.codePointAt(0)!);
}

export const hex4 = (cp: number): string => cp.toString(16).toUpperCase().padStart(4, "0");

/** Short preview of a value for stats. */
export const clip = (s: string, n = 80): string => (s.length > n ? s.slice(0, n) + "..." : s);

export const P = (en: string, kh: string): Pair => [en, kh];
