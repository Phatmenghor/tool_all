/* QR codes in the browser (qrcode-generator), with segno's choices: one segment in the most compact mode (numeric, alphanumeric,
 * else UTF-8 bytes), the smallest version for the error-correction level, and the standard mask penalty. */
import qrcode from "qrcode-generator";

export type Ecc = "L" | "M" | "Q" | "H";
const ALNUM = /^[0-9A-Z $%*+\-./:]*$/;

export interface QrMatrix {
  matrix: boolean[][];
  version: number;
  ecc: Ecc;
  mode: "numeric" | "alphanumeric" | "byte";
}

export class QrTooLong extends Error {}

/** Encode `text` (or raw bytes) into a QR matrix. Throws QrTooLong when it does not fit in version 40 at this level. */
export function makeQr(text: string | Uint8Array, ecc: Ecc = "M", minVersion = 0): QrMatrix {
  const isBytes = typeof text !== "string";
  const mode = !isBytes && /^\d+$/.test(text) ? "numeric" : !isBytes && text.length && ALNUM.test(text) ? "alphanumeric" : "byte";
  const data = isBytes ? Array.from(text, (b) => String.fromCharCode(b)).join("") : mode === "byte" ? Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join("") : text;
  const prev = qrcode.stringToBytes;
  qrcode.stringToBytes = (s: string) => Array.from(s, (c) => c.charCodeAt(0) & 0xff);
  try {
    const qr = qrcode(minVersion as TypeNumber, ecc);
    qr.addData(data, mode === "numeric" ? "Numeric" : mode === "alphanumeric" ? "Alphanumeric" : "Byte");
    qr.make();
    const n = qr.getModuleCount();
    const matrix = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
    return { matrix, version: (n - 17) / 4, ecc, mode };
  } catch (e) {
    throw new QrTooLong(e instanceof Error ? e.message : String(e));
  } finally {
    qrcode.stringToBytes = prev;
  }
}

/** segno-style SVG: one path of horizontal runs, scaled; optional light background rectangle. */
export function qrSvg(q: QrMatrix, scale: number, border: number, dark = "#000000", light: string | null = "#ffffff", xmlDecl = true): string {
  const n = q.matrix.length;
  const size = (n + border * 2) * scale;
  let d = "";
  let px = 0;
  let py = 0;
  let first = true;
  q.matrix.forEach((row, y) => {
    let x = 0;
    while (x < n) {
      if (!row[x]) {
        x++;
        continue;
      }
      let len = 0;
      while (x + len < n && row[x + len]) len++;
      const ax = x + border;
      const ay = y + border + 0.5;
      d += first ? `M${ax} ${ay}h${len}` : `m${ax - px} ${ay - py}h${len}`;
      first = false;
      px = ax + len;
      py = ay;
      x += len;
    }
  });
  const bg = light ? `<path fill="${light}" d="M0 0h${n + border * 2}v${n + border * 2}h-${n + border * 2}z"/>` : "";
  const head = xmlDecl ? '<?xml version="1.0" encoding="utf-8"?>\n' : "";
  return `${head}<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" class="segno"><g transform="scale(${scale})">${bg}<path class="qrline" stroke="${dark}" d="${d}"/></g></svg>`;
}

type TypeNumber = Parameters<typeof qrcode>[0];
