/* Python `html.escape` / `html.unescape` (HTML5 named references, invalid-charref table, longest-prefix matching). */
import TABLES from "./html-entities.json";

const T = TABLES as unknown as { html5: Record<string, string>; codepoint2name: Record<string, string> };
export const HTML5 = T.html5;
export const CODEPOINT2NAME = T.codepoint2name;

const INVALID_CHARREFS: Record<number, number> = {
  0x00: 0xfffd,
  0x0d: 0x0d,
  0x80: 0x20ac,
  0x81: 0x81,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8d: 0x8d,
  0x8e: 0x017d,
  0x8f: 0x8f,
  0x90: 0x90,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9d: 0x9d,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

function invalidCodepoint(cp: number): boolean {
  return (
    (cp >= 0x1 && cp <= 0x8) ||
    cp === 0xb ||
    (cp >= 0xe && cp <= 0x1f) ||
    (cp >= 0x7f && cp <= 0x9f) ||
    (cp >= 0xfdd0 && cp <= 0xfdef) ||
    (cp & 0xfffe) === 0xfffe
  );
}

const CHARREF = /&(#[0-9]+;?|#[xX][0-9a-fA-F]+;?|[^\t\n\f <&#;]{1,32};?)/g;

export function unescapeHtml(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(CHARREF, (_m, ref: string) => {
    if (ref[0] === "#") {
      const num =
        ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2).replace(/;$/, ""), 16) : parseInt(ref.slice(1).replace(/;$/, ""), 10);
      if (num in INVALID_CHARREFS) return String.fromCodePoint(INVALID_CHARREFS[num]);
      if ((num >= 0xd800 && num <= 0xdfff) || num > 0x10ffff) return "�";
      if (invalidCodepoint(num)) return "";
      return String.fromCodePoint(num);
    }
    if (ref in HTML5) return HTML5[ref];
    for (let x = ref.length - 1; x > 1; x--) if (ref.slice(0, x) in HTML5) return HTML5[ref.slice(0, x)] + ref.slice(x);
    return "&" + ref;
  });
}

/** `html.escape(s, quote=True)`. */
export const escapeHtml = (s: string, quote = true) => {
  let out = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (quote) out = out.replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  return out;
};
