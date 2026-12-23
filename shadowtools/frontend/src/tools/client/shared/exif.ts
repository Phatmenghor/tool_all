/* Minimal EXIF reader for the browser, shaped like Pillow's `Image.getexif()` as the worker's image tools read it.
 * Finds the TIFF block in JPEG (APP1 "Exif"), PNG (eXIf), WebP (EXIF chunk) or TIFF files and walks IFD0, the Exif IFD and the GPS IFD.
 * Tag names come from Pillow's ExifTags tables (exif-tags.json). No dependency, so no licence questions. */
import { pf, PyFloat } from "./py";
import TAGS from "./exif-tags.json";

const NAMES = (TAGS as { tags: Record<string, string> }).tags;
const GPS_NAMES = (TAGS as { gps: Record<string, string> }).gps;
const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
const EXIF_IFD = 0x8769;
const GPS_IFD = 0x8825;
const MAX_ENTRIES = 1000;

/** A raw tag value as Pillow returns it: number (int), PyFloat (rational/float), string (ASCII), Uint8Array (BYTE/UNDEFINED) or a tuple. */
export type ExifValue = number | PyFloat | string | Uint8Array | ExifValue[] | null;

export interface ExifData {
  ifd0: Map<number, ExifValue>;
  exif: Map<number, ExifValue>;
  gps: Map<number, ExifValue>;
}

const ascii4 = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

/** Locate the TIFF header ("II*\0" / "MM\0*") holding the EXIF data, or null. */
export function findTiff(b: Uint8Array): Uint8Array | null {
  const startsExif = (o: number) => ascii4(b, o) === "Exif" && b[o + 4] === 0 && b[o + 5] === 0;
  if (b.length < 8) return null;
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 0x2a))
    return b;
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o + 4 <= b.length && b[o] === 0xff) {
      const marker = b[o + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const len = (b[o + 2] << 8) | b[o + 3];
      if (marker === 0xe1 && len >= 8 && startsExif(o + 4)) return b.subarray(o + 10, Math.min(b.length, o + 2 + len));
      o += 2 + len;
    }
    return null;
  }
  if (b[0] === 0x89 && ascii4(b, 1).startsWith("PNG")) {
    let o = 8;
    while (o + 12 <= b.length) {
      const len = ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
      const type = ascii4(b, o + 4);
      if (type === "eXIf") {
        const d = b.subarray(o + 8, Math.min(b.length, o + 8 + len));
        return d.length >= 6 && ascii4(d, 0) === "Exif" ? d.subarray(6) : d;
      }
      if (type === "IEND") break;
      o += 12 + len;
    }
    return null;
  }
  if (ascii4(b, 0) === "RIFF" && ascii4(b, 8) === "WEBP") {
    let o = 12;
    while (o + 8 <= b.length) {
      const len = b[o + 4] | (b[o + 5] << 8) | (b[o + 6] << 16) | (b[o + 7] << 24);
      if (ascii4(b, o) === "EXIF") {
        const d = b.subarray(o + 8, Math.min(b.length, o + 8 + len));
        return d.length >= 6 && startsExifAt(d) ? d.subarray(6) : d;
      }
      o += 8 + len + (len & 1);
    }
  }
  return null;
}
const startsExifAt = (d: Uint8Array) => ascii4(d, 0) === "Exif" && d[4] === 0 && d[5] === 0;

/** Read IFD0 plus the Exif and GPS sub-IFDs. Returns null when the file carries no EXIF block. Malformed entries are skipped. */
export function readExif(bytes: Uint8Array): ExifData | null {
  const t = findTiff(bytes);
  if (!t || t.length < 8) return null;
  const le = t[0] === 0x49;
  const dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
  const u16 = (o: number) => dv.getUint16(o, le);
  const u32 = (o: number) => dv.getUint32(o, le);
  const value = (type: number, count: number, at: number): ExifValue => {
    const size = TYPE_SIZE[type];
    if (at + size * count > t.length) throw new RangeError("tag data out of range");
    if (type === 2) {
      let s = t.subarray(at, at + count);
      if (s.length && s[s.length - 1] === 0) s = s.subarray(0, s.length - 1);
      return Array.from(s, (c) => String.fromCharCode(c)).join("");
    }
    if (type === 1 || type === 7) return t.slice(at, at + count);
    const one = (i: number): ExifValue => {
      const o = at + i * size;
      switch (type) {
        case 3:
          return u16(o);
        case 4:
        case 13:
          return u32(o);
        case 6:
          return dv.getInt8(o);
        case 8:
          return dv.getInt16(o, le);
        case 9:
          return dv.getInt32(o, le);
        case 5:
        case 10: {
          const [n, d] = type === 5 ? [u32(o), u32(o + 4)] : [dv.getInt32(o, le), dv.getInt32(o + 4, le)];
          return d === 0 ? null : pf(n / d);
        }
        case 11:
          return pf(Number(dv.getFloat32(o, le).toPrecision(9)));
        default:
          return pf(dv.getFloat64(o, le));
      }
    };
    if (count === 1) return one(0);
    return Array.from({ length: count }, (_, i) => one(i));
  };
  const readIfd = (off: number): Map<number, ExifValue> => {
    const out = new Map<number, ExifValue>();
    if (off <= 0 || off + 2 > t.length) return out;
    const n = Math.min(u16(off), MAX_ENTRIES);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (e + 12 > t.length) break;
      const [tag, type, count] = [u16(e), u16(e + 2), u32(e + 4)];
      const size = TYPE_SIZE[type];
      if (!size || count > 1_000_000) continue;
      const at = size * count <= 4 ? e + 8 : u32(e + 8);
      try {
        out.set(tag, value(type, count, at));
      } catch {
        /* out-of-range tag: Pillow skips it too */
      }
    }
    return out;
  };
  try {
    const ifd0 = readIfd(u32(4));
    const ptr = (tag: number) => (typeof ifd0.get(tag) === "number" ? (ifd0.get(tag) as number) : 0);
    return { ifd0, exif: readIfd(ptr(EXIF_IFD)), gps: readIfd(ptr(GPS_IFD)) };
  } catch {
    return null;
  }
}

/** The worker's `_plain`: bytes decode as UTF-8 (or "<n bytes>"), floats round to 6 places, tuples keep their first 20 items. */
export function plainExif(v: ExifValue): unknown {
  if (v instanceof Uint8Array) return v.length <= 200 ? new TextDecoder("utf-8").decode(v) : `<${v.length} bytes>`;
  if (Array.isArray(v)) return v.slice(0, 20).map(plainExif);
  return v;
}

/** Iteration order of a CPython set of small non-negative ints (hash = value) built by adding `keys` in order.
 * `presize` mirrors `set(a_dict)`, which sizes the table for the whole dict before inserting. Follows Objects/setobject.c
 * (LINEAR_PROBES 9, PERTURB_SHIFT 5, grow to used*4 when 3/5 full). Pillow iterates EXIF tags through such sets. */
export function pySetOrder(keys: number[], presize: boolean): number[] {
  let table: (number | null)[] = new Array(8).fill(null);
  let fill = 0;
  const place = (t: (number | null)[], key: number) => {
    const mask = t.length - 1;
    let perturb = key;
    let i = key & mask;
    for (;;) {
      const probes = i + 9 <= mask ? 9 : 0;
      for (let j = 0; j <= probes; j++) {
        const e = t[i + j];
        if (e === null) {
          t[i + j] = key;
          return true;
        }
        if (e === key) return false;
      }
      perturb = Math.floor(perturb / 32);
      i = (i * 5 + 1 + perturb) & mask;
    }
  };
  const resize = (minused: number) => {
    let size = 8;
    while (size <= minused) size *= 2;
    const old = table;
    table = new Array(size).fill(null);
    for (const k of old) if (k !== null) place(table, k);
  };
  if (presize && keys.length * 5 >= (table.length - 1) * 3) resize(keys.length * 2);
  for (const k of keys) {
    if (!place(table, k)) continue;
    fill++;
    if (fill * 5 >= (table.length - 1) * 3) resize(fill * 4);
  }
  return table.filter((k): k is number => k !== null);
}

/** Pillow's order: an IFD iterates as set(dict-in-file-order); Exif() iterates as a fresh set fed that order one key at a time. */
const ifdOrder = (m: Map<number, ExifValue>) => pySetOrder([...m.keys()], true);

const named = (m: Map<number, ExifValue>, order: number[], names: Record<string, string>, into = new Map<string, unknown>()) => {
  for (const k of order) into.set(names[String(k)] ?? String(k), plainExif(m.get(k) ?? null));
  return into;
};

/** {exif, gps} maps keyed by Pillow tag names, in Pillow's iteration order, with MakerNote dropped (as the worker's image-metadata-viewer does). */
export function exifReport(bytes: Uint8Array): { exif: Map<string, unknown>; gps: Map<string, unknown> } {
  const d = readExif(bytes);
  if (!d) return { exif: new Map(), gps: new Map() };
  const exif = named(d.exif, ifdOrder(d.exif), NAMES, named(d.ifd0, pySetOrder(ifdOrder(d.ifd0), false), NAMES));
  exif.delete("MakerNote");
  return { exif, gps: named(d.gps, ifdOrder(d.gps), GPS_NAMES) };
}

/** EXIF Orientation (tag 274) as 1-8, or 1 when absent or invalid. */
export function exifOrientation(bytes: Uint8Array): number {
  const v = readExif(bytes)?.ifd0.get(274);
  return typeof v === "number" && v >= 1 && v <= 8 ? v : 1;
}
