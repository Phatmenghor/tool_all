import { runtimeT } from "@/i18n/runtime";
/**
 * Extract the ORIGINAL embedded images of a PDF in the browser (no upload, no canvas re-render).
 * JPEG (DCT) and JPEG 2000 (JPX) streams are saved byte-for-byte; every other image is decoded from its PDF stream
 * (Flate / LZW / ASCII85 / RunLength + predictors) and written as a PNG (gray, RGB, palette, CMYK->RGB, with soft-mask alpha).
 * The heavy libraries are imported lazily so they stay out of the initial page bundle.
 */

export interface ExtractedImage {
  filename: string;
  blob: Blob;
  pageNumber: number;
  width: number;
  height: number;
  format: "jpg" | "jp2" | "png";
}

export interface ExtractImagesResult {
  images: ExtractedImage[];
  /** Images that exist in the PDF but use a format that cannot be turned into a picture file in the browser (CCITT / JBIG2 scans). */
  skipped: number;
}

export interface ExtractImagesOptions {
  password?: string;
  /** Ignore pictures smaller than this many pixels on their shortest side (tiny logos / spacers). 0 keeps everything. */
  minSize?: number;
  onProgress?: (pct: number) => void;
}

// ───────────────────────── PNG encoder ─────────────────────────

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array, start: number, end: number): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

export interface PngSpec {
  width: number;
  height: number;
  /** PNG colour type: 0 gray, 2 RGB, 3 palette, 4 gray+alpha, 6 RGBA */
  colorType: 0 | 2 | 3 | 4 | 6;
  bitDepth: 1 | 2 | 4 | 8 | 16;
  /** Packed rows exactly as PNG wants them (byte-aligned rows, no filter byte). */
  data: Uint8Array;
  palette?: Uint8Array;
}

export async function encodePng(spec: PngSpec): Promise<Uint8Array> {
  const { deflate } = await import("pako");
  const { width, height, colorType, bitDepth, data, palette } = spec;
  const channels = colorType === 2 ? 3 : colorType === 6 ? 4 : colorType === 4 ? 2 : 1;
  const rowBytes = Math.ceil((width * channels * bitDepth) / 8);
  if (data.length < rowBytes * height) throw new Error(runtimeT("engineErrors.pdf.imageDataIsShorterThan"));
  const raw = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr)];
  if (colorType === 3 && palette) parts.push(chunk("PLTE", palette));
  parts.push(chunk("IDAT", deflate(raw, { level: 6 })), chunk("IEND", new Uint8Array(0)));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// ───────────────────────── helpers ─────────────────────────

async function readBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") return new Uint8Array(await blob.arrayBuffer());
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(blob);
  });
}

const stemOf = (name: string) => (name.replace(/\.[^./\\]+$/, "") || "document").replace(/[^\p{L}\p{N}._-]+/gu, "_");

function cmykToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  // simple, predictable conversion (values 0..255)
  const kk = 1 - k / 255;
  return [Math.round((255 - c) * kk), Math.round((255 - m) * kk), Math.round((255 - y) * kk)];
}

type PdfLib = typeof import("@cantoo/pdf-lib");

/** The pieces of the pdf-lib object model used below, kept loosely typed because the raw object graph is dynamic. */
type Obj = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function filtersOf(PL: PdfLib, dict: Obj): string[] {
  const f = dict.lookup(PL.PDFName.of("Filter"));
  if (!f) return [];
  if (f instanceof PL.PDFName) return [f.decodeText()];
  if (f instanceof PL.PDFArray) return f.asArray().map((x: Obj) => (dict.context.lookup(x) as Obj).decodeText());
  return [];
}

const numOf = (PL: PdfLib, o: Obj, fallback: number) => (o instanceof PL.PDFNumber ? o.asNumber() : fallback);

interface ColorInfo {
  kind: "gray" | "rgb" | "cmyk" | "indexed";
  n: number;
  base?: ColorInfo;
  hival?: number;
  lookup?: Uint8Array;
}

function colorInfo(PL: PdfLib, dict: Obj, cs: Obj, depth = 0): ColorInfo | null {
  const ctx = dict.context;
  const v = cs instanceof PL.PDFRef ? ctx.lookup(cs) : cs;
  if (!v || depth > 3) return null;
  if (v instanceof PL.PDFName) {
    const n = v.decodeText();
    if (n === "DeviceGray" || n === "G" || n === "CalGray") return { kind: "gray", n: 1 };
    if (n === "DeviceRGB" || n === "RGB" || n === "CalRGB") return { kind: "rgb", n: 3 };
    if (n === "DeviceCMYK" || n === "CMYK") return { kind: "cmyk", n: 4 };
    return null;
  }
  if (v instanceof PL.PDFArray) {
    const first = ctx.lookup(v.get(0)) as Obj;
    const tag = first instanceof PL.PDFName ? first.decodeText() : "";
    if (tag === "ICCBased") {
      const prof = ctx.lookup(v.get(1)) as Obj;
      const n = prof?.dict ? numOf(PL, prof.dict.lookup(PL.PDFName.of("N")), 3) : 3;
      return n === 1 ? { kind: "gray", n: 1 } : n === 4 ? { kind: "cmyk", n: 4 } : { kind: "rgb", n: 3 };
    }
    if (tag === "CalGray") return { kind: "gray", n: 1 };
    if (tag === "CalRGB" || tag === "Lab") return { kind: "rgb", n: 3 };
    if (tag === "Indexed" || tag === "I") {
      const base = colorInfo(PL, dict, v.get(1), depth + 1);
      const hival = numOf(PL, ctx.lookup(v.get(2)), 255);
      const lk = ctx.lookup(v.get(3)) as Obj;
      let lookup: Uint8Array | undefined;
      if (lk instanceof PL.PDFHexString || lk instanceof PL.PDFString) lookup = lk.asBytes();
      else if (lk instanceof PL.PDFRawStream) lookup = PL.decodePDFRawStream(lk).decode();
      if (!base || !lookup) return null;
      return { kind: "indexed", n: 1, base, hival, lookup };
    }
  }
  return null;
}

function decodedSamples(PL: PdfLib, stream: Obj): Uint8Array {
  return PL.decodePDFRawStream(stream).decode();
}

/** Turns one decoded image stream into a PNG. Returns null for combinations that cannot be drawn faithfully. */
async function imageStreamToPng(PL: PdfLib, stream: Obj): Promise<{ png: Uint8Array; width: number; height: number } | null> {
  const dict = stream.dict;
  const width = numOf(PL, dict.lookup(PL.PDFName.of("Width")), 0);
  const height = numOf(PL, dict.lookup(PL.PDFName.of("Height")), 0);
  if (width <= 0 || height <= 0 || width * height > 120_000_000) return null;
  const isMask = dict.lookup(PL.PDFName.of("ImageMask")) === PL.PDFBool.True;
  const bpc = isMask ? 1 : numOf(PL, dict.lookup(PL.PDFName.of("BitsPerComponent")), 8);
  const cs = isMask ? null : colorInfo(PL, dict, dict.get(PL.PDFName.of("ColorSpace")));
  if (!isMask && !cs) return null;
  const data = decodedSamples(PL, stream);
  const decodeArr = dict.lookup(PL.PDFName.of("Decode"));
  const inverted = decodeArr instanceof PL.PDFArray && numOf(PL, decodeArr.lookup(0), 0) === 1;

  // optional soft mask -> alpha (8-bit images only)
  let alpha: Uint8Array | null = null;
  const smaskRef = dict.lookup(PL.PDFName.of("SMask"));
  if (smaskRef instanceof PL.PDFRawStream && bpc === 8) {
    const sw = numOf(PL, smaskRef.dict.lookup(PL.PDFName.of("Width")), 0);
    const sh = numOf(PL, smaskRef.dict.lookup(PL.PDFName.of("Height")), 0);
    const sbpc = numOf(PL, smaskRef.dict.lookup(PL.PDFName.of("BitsPerComponent")), 8);
    if (sw === width && sh === height && sbpc === 8) {
      const a = decodedSamples(PL, smaskRef);
      if (a.length >= width * height) alpha = a;
    }
  }

  if (isMask) {
    const rowBytes = Math.ceil(width / 8);
    const out = new Uint8Array(rowBytes * height);
    out.set(data.subarray(0, out.length));
    if (inverted) for (let i = 0; i < out.length; i++) out[i] ^= 0xff;
    return { png: await encodePng({ width, height, colorType: 0, bitDepth: 1, data: out }), width, height };
  }

  if (cs!.kind === "gray" && !alpha && [1, 2, 4, 8, 16].includes(bpc)) {
    const rowBytes = Math.ceil((width * bpc) / 8);
    const out = data.slice(0, rowBytes * height);
    if (inverted) for (let i = 0; i < out.length; i++) out[i] ^= 0xff;
    return { png: await encodePng({ width, height, colorType: 0, bitDepth: bpc as 1 | 2 | 4 | 8 | 16, data: out }), width, height };
  }
  if (cs!.kind === "rgb" && !alpha && (bpc === 8 || bpc === 16)) {
    const out = data.slice(0, width * height * 3 * (bpc / 8));
    return { png: await encodePng({ width, height, colorType: 2, bitDepth: bpc as 8 | 16, data: out }), width, height };
  }
  if (cs!.kind === "indexed" && !alpha && [1, 2, 4, 8].includes(bpc) && cs!.base) {
    const base = cs!.base;
    const count = Math.min(256, (cs!.hival ?? 255) + 1);
    const pal = new Uint8Array(count * 3);
    for (let i = 0; i < count; i++) {
      const L = cs!.lookup!;
      if (base.kind === "rgb") {
        pal[i * 3] = L[i * 3] ?? 0;
        pal[i * 3 + 1] = L[i * 3 + 1] ?? 0;
        pal[i * 3 + 2] = L[i * 3 + 2] ?? 0;
      } else if (base.kind === "gray") {
        const g = L[i] ?? 0;
        pal[i * 3] = pal[i * 3 + 1] = pal[i * 3 + 2] = g;
      } else {
        const [r, g, b] = cmykToRgb(L[i * 4] ?? 0, L[i * 4 + 1] ?? 0, L[i * 4 + 2] ?? 0, L[i * 4 + 3] ?? 0);
        pal[i * 3] = r;
        pal[i * 3 + 1] = g;
        pal[i * 3 + 2] = b;
      }
    }
    const rowBytes = Math.ceil((width * bpc) / 8);
    return {
      png: await encodePng({
        width,
        height,
        colorType: 3,
        bitDepth: bpc as 1 | 2 | 4 | 8,
        data: data.slice(0, rowBytes * height),
        palette: pal,
      }),
      width,
      height,
    };
  }

  // everything else (CMYK, or any 8-bit space with alpha): expand to 8-bit RGB(A)
  if (bpc !== 8) return null;
  const px = width * height;
  const hasA = !!alpha;
  const out = new Uint8Array(px * (hasA ? 4 : 3));
  const get = (i: number): [number, number, number] => {
    switch (cs!.kind) {
      case "gray": {
        const g = data[i] ?? 0;
        return [g, g, g];
      }
      case "rgb":
        return [data[i * 3] ?? 0, data[i * 3 + 1] ?? 0, data[i * 3 + 2] ?? 0];
      case "cmyk":
        return cmykToRgb(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0, data[i * 4 + 3] ?? 0);
      default: {
        const idx = Math.min(data[i] ?? 0, cs!.hival ?? 255);
        const b = cs!.base!,
          L = cs!.lookup!;
        if (b.kind === "rgb") return [L[idx * 3] ?? 0, L[idx * 3 + 1] ?? 0, L[idx * 3 + 2] ?? 0];
        if (b.kind === "gray") {
          const g = L[idx] ?? 0;
          return [g, g, g];
        }
        return cmykToRgb(L[idx * 4] ?? 0, L[idx * 4 + 1] ?? 0, L[idx * 4 + 2] ?? 0, L[idx * 4 + 3] ?? 0);
      }
    }
  };
  const step = hasA ? 4 : 3;
  for (let i = 0; i < px; i++) {
    const [r, g, b] = get(i);
    out[i * step] = r;
    out[i * step + 1] = g;
    out[i * step + 2] = b;
    if (hasA) out[i * 4 + 3] = alpha![i];
  }
  return { png: await encodePng({ width, height, colorType: hasA ? 6 : 2, bitDepth: 8, data: out }), width, height };
}

// ───────────────────────── main ─────────────────────────

export async function extractImagesFromPdf(
  file: Blob & { name?: string },
  options: ExtractImagesOptions = {},
): Promise<ExtractImagesResult> {
  const PL = await import("@cantoo/pdf-lib");
  const bytes = await readBytes(file);
  let doc: Awaited<ReturnType<typeof PL.PDFDocument.load>>;
  try {
    doc = await PL.PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false, password: options.password });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/encrypt|password/i.test(msg)) throw new Error(runtimeT("engineErrors.pdf.thisPdfIsPasswordProtected"));
    throw new Error(runtimeT("engineErrors.pdf.thisFileCouldNotBe"));
  }
  const ctx = doc.context;
  const base = stemOf((file as { name?: string }).name ?? "document");
  const minSize = options.minSize ?? 0;
  const seen = new Set<string>();
  const images: ExtractedImage[] = [];
  let skipped = 0;
  const pages = doc.getPages();

  const handleImage = async (stream: Obj, pageNumber: number, counter: { n: number }) => {
    const filters = filtersOf(PL, stream.dict);
    const w = numOf(PL, stream.dict.lookup(PL.PDFName.of("Width")), 0);
    const h = numOf(PL, stream.dict.lookup(PL.PDFName.of("Height")), 0);
    if (Math.min(w, h) < minSize) return;
    const last = filters[filters.length - 1];
    const idx = ++counter.n;
    const stem = `${base}_p${pageNumber}_${idx}`;
    if (last === "DCTDecode" && filters.length === 1) {
      images.push({
        filename: `${stem}.jpg`,
        blob: new Blob([stream.getContents()], { type: "image/jpeg" }),
        pageNumber,
        width: w,
        height: h,
        format: "jpg",
      });
      return;
    }
    if (last === "JPXDecode" && filters.length === 1) {
      images.push({
        filename: `${stem}.jp2`,
        blob: new Blob([stream.getContents()], { type: "image/jp2" }),
        pageNumber,
        width: w,
        height: h,
        format: "jp2",
      });
      return;
    }
    if (last === "CCITTFaxDecode" || last === "JBIG2Decode" || last === "JPXDecode" || last === "DCTDecode") {
      skipped++;
      counter.n--;
      return;
    }
    try {
      const r = await imageStreamToPng(PL, stream);
      if (!r) {
        skipped++;
        counter.n--;
        return;
      }
      images.push({
        filename: `${stem}.png`,
        blob: new Blob([r.png as BlobPart], { type: "image/png" }),
        pageNumber,
        width: r.width,
        height: r.height,
        format: "png",
      });
    } catch {
      skipped++;
      counter.n--;
    }
  };

  const walkResources = async (resources: Obj, pageNumber: number, counter: { n: number }, depth: number) => {
    if (!resources || depth > 3) return;
    const xo = ctx.lookup(resources.get(PL.PDFName.of("XObject"))) as Obj;
    if (!(xo instanceof PL.PDFDict)) return;
    for (const [, ref] of xo.entries()) {
      const key = ref instanceof PL.PDFRef ? ref.tag : null;
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      const obj = ctx.lookup(ref) as Obj;
      if (!(obj instanceof PL.PDFRawStream)) continue;
      const sub = obj.dict.lookup(PL.PDFName.of("Subtype"));
      if (sub === PL.PDFName.of("Image")) await handleImage(obj, pageNumber, counter);
      else if (sub === PL.PDFName.of("Form"))
        await walkResources(ctx.lookup(obj.dict.get(PL.PDFName.of("Resources"))), pageNumber, counter, depth + 1);
    }
  };

  for (let i = 0; i < pages.length; i++) {
    const counter = { n: 0 };
    const node = pages[i].node;
    const res = (node as Obj).Resources?.() ?? node.get(PL.PDFName.of("Resources"));
    await walkResources(ctx.lookup(res) as Obj, i + 1, counter, 0);
    options.onProgress?.(Math.round(((i + 1) / pages.length) * 100));
  }
  return { images, skipped };
}

export { stemOf as imageStemOf };
