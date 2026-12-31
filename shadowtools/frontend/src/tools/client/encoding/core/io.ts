/* Input and output byte formats shared by the converters (text, hex, Base64, binary, decimal ...). */
import { bytesToLatin1, fromHex, latin1ToBytes, toHex, utf8, utf8Strict, wrapLines } from "./bytes";
import { ERR, fail } from "./errors";
import { decodeBase, encodeBase, type BaseName } from "./base-codecs";

export const BYTE_FORMATS = ["utf8", "hex", "base64", "base64url", "binary", "decimal", "octal", "latin1"] as const;
export type ByteFormat = (typeof BYTE_FORMATS)[number];

const BASE_DIGITS: Record<"binary" | "decimal" | "octal", { radix: number; width: number }> = {
  binary: { radix: 2, width: 8 },
  decimal: { radix: 10, width: 0 },
  octal: { radix: 8, width: 3 },
};

/** Parses text in the given format into bytes. */
export function parseBytes(text: string, fmt: ByteFormat): Uint8Array {
  switch (fmt) {
    case "utf8":
      return utf8(text);
    case "latin1":
      return latin1ToBytes(text);
    case "hex":
      return fromHex(text);
    case "base64":
    case "base64url":
      return decodeBase(fmt, text, { strict: false });
    default: {
      const { radix } = BASE_DIGITS[fmt];
      const parts = text
        .trim()
        .split(/[\s,;]+/)
        .filter(Boolean);
      return Uint8Array.from(parts, (p) => {
        const clean = p.replace(/^0[bBoO]/, "");
        const v = parseInt(clean, radix);
        if (Number.isNaN(v) || v < 0 || v > 255 || v.toString(radix) !== clean.replace(/^0+(?=.)/, "")) {
          return fail("BAD_BYTE", ERR.badInput, { detail: `"${p}" is not a ${fmt} byte (0-255)` });
        }
        return v;
      });
    }
  }
}

/** Formats bytes as text in the given format (`utf8` decodes strictly). */
export function formatBytes(bytes: Uint8Array, fmt: ByteFormat, opts: { sep?: string; width?: number; upper?: boolean } = {}): string {
  const sep = opts.sep ?? " ";
  switch (fmt) {
    case "utf8":
      return utf8Strict(bytes);
    case "latin1":
      return bytesToLatin1(bytes);
    case "hex":
      return toHex(bytes, sep === "none" ? "" : sep, opts.upper);
    case "base64":
    case "base64url": {
      const s = encodeBase(fmt, bytes);
      return opts.width ? wrapLines(s, opts.width) : s;
    }
    default: {
      const { radix, width } = BASE_DIGITS[fmt];
      return Array.from(bytes, (b) => b.toString(radix).padStart(width, "0")).join(sep === "none" ? "" : sep);
    }
  }
}

export type { BaseName };
