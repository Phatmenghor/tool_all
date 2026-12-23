/* Minimal PNG encoder (8-bit RGB / RGBA, no interlace) using pako's zlib - works in the page, in workers and in tests (no canvas). */
import { deflate } from "pako";

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Encode raw pixels (rgba: width*height*4 bytes) as a PNG file. RGB is written when every pixel is opaque. */
export function encodePng(width: number, height: number, rgba: Uint8Array | Uint8ClampedArray): Uint8Array {
  let opaque = true;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] !== 255) {
      opaque = false;
      break;
    }
  }
  const ch = opaque ? 3 : 4;
  const stride = width * ch + 1;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      const d = y * stride + 1 + x * ch;
      raw[d] = rgba[s];
      raw[d + 1] = rgba[s + 1];
      raw[d + 2] = rgba[s + 2];
      if (!opaque) raw[d + 3] = rgba[s + 3];
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr.set([8, opaque ? 2 : 6, 0, 0, 0], 8);
  const sig = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", deflate(raw, { level: 9 })), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export const hexRgb = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

/** A black-and-white module matrix drawn at `scale` pixels per module with a `border` of light modules. */
export function matrixPng(matrix: boolean[][], scale: number, border: number, dark = "#000000", light = "#ffffff"): Uint8Array {
  const n = matrix.length;
  const w = matrix[0]?.length ?? 0;
  const W = (w + border * 2) * scale;
  const H = (n + border * 2) * scale;
  const [dr, dg, db] = hexRgb(dark);
  const [lr, lg, lb] = hexRgb(light);
  const px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const my = Math.floor(y / scale) - border;
    for (let x = 0; x < W; x++) {
      const mx = Math.floor(x / scale) - border;
      const on = my >= 0 && my < n && mx >= 0 && mx < w && matrix[my][mx];
      const i = (y * W + x) * 4;
      px[i] = on ? dr : lr;
      px[i + 1] = on ? dg : lg;
      px[i + 2] = on ? db : lb;
      px[i + 3] = 255;
    }
  }
  return encodePng(W, H, px);
}
