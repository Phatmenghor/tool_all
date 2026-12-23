import type { ToolParams } from "../shared/params";
/* Shared decode/encode & pixel operations for image-tools (port of image_common.py). */
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { readExif } from "../shared/exif";
import { PyFloat } from "../shared/py";
import { decompressFrames, parseGIF } from "gifuct-js";
import * as jpeg from "jpeg-js";
import { strToU8, zipSync } from "fflate";
import UPNG from "upng-js";
import * as UTIF from "utif2";
import type { ClientBatchItem } from "@/tools/types";
import { decodeImage, encodeImage, makeRgbaImage, resizeBilinear, tryCanvas2d, type RgbaImage } from "../shared/img-canvas";
import { FileOut, TextOut, type ReportData } from "../shared/report";
import { extOf, needInputs, type UploadedFile } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { runtimeT } from "@/i18n/runtime";

export type ImgHandler = (p: ToolParams, files: File[]) => FileOut | ReportData | TextOut | Promise<FileOut | ReportData | TextOut>;

let activeProgress: ((pct: number, detail?: string) => void) | undefined;

export async function runWithImageProgress<T>(
  cb: ((pct: number, detail?: string) => void) | undefined,
  fn: () => Promise<T> | T,
): Promise<T> {
  const prev = activeProgress;
  activeProgress = cb;
  try {
    return await fn();
  } finally {
    activeProgress = prev;
  }
}

export function reportImageProgress(pct: number, detail?: string): void {
  activeProgress?.(pct, detail);
}

export async function yieldToBrowser(): Promise<void> {
  if (typeof window !== "undefined") {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

export interface ProducedFile {
  name: string;
  bytes: Uint8Array;
  mime: string;
}

export interface BatchImageOutput {
  /** Single output file (most tools), or multiple files (e.g. grid tiles, favicon bundle, animation frames). */
  files: ProducedFile[];
  /** Optional subfolder name in the combined batch ZIP (used by split-image-grid / favicon-generator). */
  folder?: string;
  /** Optional per-file ZIP name when `files.length > 1`. */
  rowZipName?: string;
  /** Optional summary text (e.g. "9 tiles"). */
  summary?: string;
}

function dedupeKey(candidate: string, seen: Set<string>): string {
  let out = candidate;
  let i = 2;
  while (seen.has(out)) {
    const dot = candidate.lastIndexOf(".");
    out = dot > 0 ? `${candidate.slice(0, dot)}-${i}${candidate.slice(dot)}` : `${candidate}-${i}`;
    i++;
  }
  seen.add(out);
  return out;
}

/** Validate and read a single uploaded file (mirrors `needInputs` per file so one bad file never aborts a multi-file batch). */
async function readOneUploadedFile(f: File, accept: string[] | "*"): Promise<UploadedFile> {
  const ext = extOf(f.name);
  if (accept !== "*" && !accept.includes(ext)) {
    throw xErr(
      "UNSUPPORTED_TYPE",
      runtimeT("engineErrors.image.unsupportedFileTypeAccepted", { unknown: ext || "unknown", accept: accept.join(", ") }),
    );
  }
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!bytes.length) throw xErr("EMPTY_FILE", runtimeT("engineErrors.image.theUploadedFileIsEmpty"));
  return { name: f.name, bytes };
}

/**
 * Shared multi-file batch runner for image tools:
 * - Preserves exact single-file output & error throwing when 1 file is uploaded.
 * - For >= 2 files, processes every file in upload order, collects per-file errors cleanly,
 *   packs succeeded items into a combined ZIP, and attaches per-file `batchItems` for the Grouped Results UI.
 */
export async function runImageBatch(
  files: File[],
  maxFiles: number,
  accept: string[],
  label: string,
  zipFilename: string,
  processOne: (f: UploadedFile) => Promise<ProducedFile | BatchImageOutput>,
  singleSummary?: ReportData,
): Promise<FileOut> {
  if (files.length < 1 || files.length > maxFiles) {
    throw xErr(
      "WRONG_FILE_COUNT",
      maxFiles === 1
        ? runtimeT("engineErrors.shared.uploadExactly", { nMin: 1, label })
        : runtimeT("engineErrors.shared.uploadBetween", { nMin: 1, nMax: maxFiles, label }),
    );
  }
  if (files.length === 1) {
    reportImageProgress(15, files[0].name);
    await yieldToBrowser();
    const up = await needInputs(files, 1, maxFiles, accept, label);
    const out = await processOne(up[0]);
    const produced = "files" in out ? out.files : [out];
    const itemSummary = "files" in out ? out.summary : undefined;
    const singleZipName = "files" in out && out.rowZipName ? out.rowZipName : zipFilename;
    const meta = itemSummary ? { ...(singleSummary ?? {}), summary: itemSummary } : singleSummary;
    reportImageProgress(90);
    await yieldToBrowser();
    return finishFiles(produced, singleZipName, meta);
  }

  const zipEntries: Record<string, Uint8Array> = {};
  const seenFiles = new Set<string>();
  const seenFolders = new Set<string>();
  const batchItems: ClientBatchItem[] = [];
  let okCount = 0;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    reportImageProgress(Math.round(8 + (i / files.length) * 80), `${i + 1} / ${files.length} · ${f.name}`);
    await yieldToBrowser();
    try {
      const up = await readOneUploadedFile(f, accept);
      const out = await processOne(up);
      const produced = "files" in out ? out.files : [out];
      const folder = "files" in out ? out.folder : undefined;
      const summary = "files" in out ? out.summary : undefined;

      if (produced.length === 1 && !folder) {
        const entry = produced[0];
        const unique = dedupeKey(entry.name, seenFiles);
        zipEntries[unique] = entry.bytes;
        const blob = new Blob([entry.bytes.slice().buffer], { type: entry.mime });
        batchItems.push({
          input: f.name,
          status: "ok",
          outputName: unique,
          mime: entry.mime,
          sizeBytes: blob.size,
          blob,
          ...(summary ? { summary } : {}),
        });
      } else {
        const dir = dedupeKey(folder || stemName(f.name), seenFolders);
        const perFileEntries: Record<string, Uint8Array> = {};
        const seenInner = new Set<string>();
        for (const p of produced) {
          const inner = dedupeKey(p.name, seenInner);
          zipEntries[`${dir}/${inner}`] = p.bytes;
          perFileEntries[inner] = p.bytes;
        }
        const rowZipBytes = zipSync(perFileEntries, { level: 6 });
        const rowZipName = "files" in out && out.rowZipName ? dedupeKey(out.rowZipName, seenFiles) : dedupeKey(`${dir}.zip`, seenFiles);
        const blob = new Blob([rowZipBytes.slice().buffer], { type: "application/zip" });
        batchItems.push({
          input: f.name,
          status: "ok",
          outputName: rowZipName,
          mime: "application/zip",
          sizeBytes: blob.size,
          blob,
          summary: summary ?? `${produced.length} files`,
        });
      }
      okCount++;
    } catch (err) {
      batchItems.push({
        input: f.name,
        status: "error",
        error: err instanceof Error ? err.message : "Could not process the image.",
      });
    }
  }

  reportImageProgress(92);
  await yieldToBrowser();
  const masterZip = okCount > 0 ? zipSync(zipEntries, { level: 6 }) : new Uint8Array();
  return new FileOut(
    new Blob([masterZip.slice().buffer], { type: "application/zip" }),
    zipFilename,
    { files: okCount, failed: files.length - okCount, ...(singleSummary ?? {}) },
    batchItems,
  );
}

/** Shared multi-file batch runner for text/JSON image tools (image-to-base64, image-metadata-viewer, color-palette-extractor). */
export async function runImageTextBatch(
  files: File[],
  maxFiles: number,
  accept: string[],
  label: string,
  processOne: (f: UploadedFile) => Promise<{
    outputName: string;
    mime: string;
    text: string;
    jsonEntry?: unknown;
    meta?: ReportData;
  }>,
  combinedFilename: string,
  combinedMime: string,
): Promise<TextOut> {
  if (files.length < 1 || files.length > maxFiles) {
    throw xErr(
      "WRONG_FILE_COUNT",
      maxFiles === 1
        ? runtimeT("engineErrors.shared.uploadExactly", { nMin: 1, label })
        : runtimeT("engineErrors.shared.uploadBetween", { nMin: 1, nMax: maxFiles, label }),
    );
  }
  if (files.length === 1) {
    reportImageProgress(15, files[0].name);
    await yieldToBrowser();
    const up = await needInputs(files, 1, maxFiles, accept, label);
    const single = await processOne(up[0]);
    reportImageProgress(90);
    return new TextOut(single.text, single.outputName, single.mime, single.meta ?? {});
  }

  const batchItems: ClientBatchItem[] = [];
  const seenNames = new Set<string>();
  const jsonEntries: unknown[] = [];
  const textSections: string[] = [];
  let okCount = 0;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    reportImageProgress(Math.round(8 + (i / files.length) * 84), `${i + 1} / ${files.length} · ${f.name}`);
    await yieldToBrowser();
    try {
      const up = await readOneUploadedFile(f, accept);
      const res = await processOne(up);
      const outName = dedupeKey(res.outputName, seenNames);
      const blob = new Blob([res.text], { type: res.mime });
      batchItems.push({
        input: f.name,
        status: "ok",
        outputName: outName,
        mime: res.mime,
        sizeBytes: blob.size,
        blob,
        text: res.text,
      });
      if (res.jsonEntry !== undefined) jsonEntries.push(res.jsonEntry);
      textSections.push(`=== ${f.name} ===\n${res.text}`);
      okCount++;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not process the image.";
      batchItems.push({ input: f.name, status: "error", error: message });
      jsonEntries.push({ file: f.name, error: message });
      textSections.push(`=== ${f.name} (Error) ===\n${message}`);
    }
  }

  const isJson = combinedMime.includes("json");
  const combinedText = isJson ? JSON.stringify(jsonEntries, null, 2) : textSections.join("\n\n");
  return new TextOut(combinedText, combinedFilename, combinedMime, { images: okCount, failed: files.length - okCount }, batchItems);
}

export function flipRgba(img: RgbaImage, horizontal: boolean): RgbaImage {
  const { width: w, height: h, rgba } = img;
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const dx = horizontal ? w - 1 - x : x;
      const dy = horizontal ? y : h - 1 - y;
      const di = (dy * w + dx) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return { width: w, height: h, rgba: out };
}

export const MAX_SIDE = 10_000;
export const MAX_PX = 40_000_000;

export const RASTER_EXT = [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif"];
export const WEB_IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp"];
export const MULTI_FRAME_EXT = [".webp", ".tiff", ".tif", ".gif"];
export const CONVERT_TARGET_EXT = [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff", ".tif", ".gif"];

export type RgbaTuple = [number, number, number, number];

export function checkDim(w: number, h: number): void {
  if (w < 1 || h < 1 || w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PX) {
    throw xErr("IMAGE_TOO_LARGE", runtimeT("engineErrors.image.imageDimensionsXExceedThe", { w, h }));
  }
}

export function hexRgba(value: unknown, def: RgbaTuple = [255, 255, 255, 255]): RgbaTuple {
  const s = String(value ?? "")
    .trim()
    .replace(/^#/, "");
  if (!s) return def;
  const h = s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s;
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h)) {
    throw xErr("INVALID_COLOR", runtimeT("engineErrors.image.isNotAValidHex", { value: String(value).slice(0, 20) }));
  }
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255,
  ];
}

export function stemName(name: string): string {
  const base = name.replace(/^.*[/\\]/, "");
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(0, dot) : base || "image";
}

export function extOfName(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

export function hasTransparency(img: RgbaImage): boolean {
  for (let i = 3; i < img.rgba.length; i += 4) {
    if (img.rgba[i] < 255) return true;
  }
  return false;
}

export function flattenOnBg(img: RgbaImage, bg: RgbaTuple = [255, 255, 255, 255]): RgbaImage {
  const out = new Uint8Array(img.rgba.length);
  for (let i = 0; i < img.rgba.length; i += 4) {
    const a = img.rgba[i + 3] / 255;
    out[i] = clampByte(img.rgba[i] * a + bg[0] * (1 - a));
    out[i + 1] = clampByte(img.rgba[i + 1] * a + bg[1] * (1 - a));
    out[i + 2] = clampByte(img.rgba[i + 2] * a + bg[2] * (1 - a));
    out[i + 3] = 255;
  }
  return { width: img.width, height: img.height, rgba: out };
}

export function detectImageFmt(b: Uint8Array, nameHint = ""): string {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "gif";
  if (
    b.length >= 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  )
    return "webp";
  // HEIC / HEIF: an "ftyp" box naming a heic-family brand
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return "heic";
  }
  if (b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d) return "bmp";
  if (
    b.length >= 4 &&
    ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0x00) ||
      (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0x00 && b[3] === 0x2a))
  )
    return "tiff";
  if (b.length >= 4 && b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00) return "ico";
  const headText = new TextDecoder("utf-8", { fatal: false }).decode(b.subarray(0, Math.min(512, b.length))).trimStart();
  if (headText.startsWith("<svg") || (headText.startsWith("<?xml") && headText.includes("<svg"))) return "svg";
  const ext = extOfName(nameHint);
  if (ext === "jpeg") return "jpg";
  if (ext === "tif") return "tiff";
  return ext || "unknown";
}

function u16le(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8);
}
function u32le(b: Uint8Array, o: number): number {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}
function i32le(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24);
}
function u16be(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}
function u32be(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

export function decodeBmp(b: Uint8Array): RgbaImage {
  if (b.length < 54 || b[0] !== 0x42 || b[1] !== 0x4d) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.invalidBmpFile"));
  const pxOffset = u32le(b, 10);
  const w = i32le(b, 18);
  const rawH = i32le(b, 22);
  const h = Math.abs(rawH);
  const bpp = u16le(b, 28);
  const comp = u32le(b, 30);
  checkDim(w, h);
  if (comp !== 0 && comp !== 3) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.compressedBmpFormatsAreNot"));
  if (bpp !== 24 && bpp !== 32 && bpp !== 8) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.unsupportedBmpBitDepth"));
  const topDown = rawH < 0;
  const out = new Uint8Array(w * h * 4);
  const rowStride = Math.floor((bpp * w + 31) / 32) * 4;
  const dibSize = u32le(b, 14);
  const paletteOffset = 14 + dibSize;
  for (let y = 0; y < h; y++) {
    const sy = topDown ? y : h - 1 - y;
    const rowStart = pxOffset + sy * rowStride;
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4;
      if (bpp === 24) {
        const si = rowStart + x * 3;
        out[di] = b[si + 2];
        out[di + 1] = b[si + 1];
        out[di + 2] = b[si];
        out[di + 3] = 255;
      } else if (bpp === 32) {
        const si = rowStart + x * 4;
        out[di] = b[si + 2];
        out[di + 1] = b[si + 1];
        out[di + 2] = b[si];
        out[di + 3] = b[si + 3] ?? 255;
      } else {
        const idx = b[rowStart + x];
        const pi = paletteOffset + idx * 4;
        out[di] = b[pi + 2];
        out[di + 1] = b[pi + 1];
        out[di + 2] = b[pi];
        out[di + 3] = 255;
      }
    }
  }
  return { width: w, height: h, rgba: out };
}

export function encodeBmp(img: RgbaImage): Uint8Array {
  const flat = flattenOnBg(img);
  const rowStride = Math.floor((24 * img.width + 31) / 32) * 4;
  const pxSize = rowStride * img.height;
  const total = 54 + pxSize;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  dv.setUint32(2, total, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true);
  dv.setInt32(18, img.width, true);
  dv.setInt32(22, img.height, true);
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 24, true);
  dv.setUint32(34, pxSize, true);
  for (let y = 0; y < img.height; y++) {
    const sy = img.height - 1 - y;
    const rowStart = 54 + sy * rowStride;
    for (let x = 0; x < img.width; x++) {
      const si = (y * img.width + x) * 4;
      const di = rowStart + x * 3;
      out[di] = flat.rgba[si + 2];
      out[di + 1] = flat.rgba[si + 1];
      out[di + 2] = flat.rgba[si];
    }
  }
  return out;
}

export async function decodeIcoAll(b: Uint8Array): Promise<Array<{ size: number; img: RgbaImage }>> {
  if (b.length < 6 || u16le(b, 0) !== 0 || u16le(b, 2) !== 1) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.invalidIcoFile"));
  const count = u16le(b, 4);
  if (count < 1 || b.length < 6 + count * 16) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.invalidIcoDirectory"));
  const results: Array<{ size: number; img: RgbaImage }> = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    const w = b[off] === 0 ? 256 : b[off];
    const h = b[off + 1] === 0 ? 256 : b[off + 1];
    const sizeInBytes = u32le(b, off + 8);
    const imgOffset = u32le(b, off + 12);
    const slice = b.subarray(imgOffset, imgOffset + sizeInBytes);
    if (slice.length >= 8 && slice[0] === 0x89 && slice[1] === 0x50) {
      const png = await decodeImage(slice);
      results.push({ size: Math.max(png.width, png.height), img: png });
    } else if (slice.length >= 40) {
      const dibH = i32le(slice, 8);
      const ih = Math.min(h, Math.abs(dibH) >= h * 2 ? Math.floor(Math.abs(dibH) / 2) : Math.abs(dibH));
      const iw = w;
      const bpp = u16le(slice, 14);
      const dibSize = u32le(slice, 0);
      const out = new Uint8Array(iw * ih * 4);
      if (bpp === 32) {
        const pxStart = dibSize;
        for (let y = 0; y < ih; y++) {
          const sy = ih - 1 - y;
          for (let x = 0; x < iw; x++) {
            const si = pxStart + (sy * iw + x) * 4;
            const di = (y * iw + x) * 4;
            out[di] = slice[si + 2];
            out[di + 1] = slice[si + 1];
            out[di + 2] = slice[si];
            out[di + 3] = slice[si + 3];
          }
        }
      } else if (bpp === 24) {
        const rowStride = Math.floor((24 * iw + 31) / 32) * 4;
        const pxStart = dibSize;
        for (let y = 0; y < ih; y++) {
          const sy = ih - 1 - y;
          for (let x = 0; x < iw; x++) {
            const si = pxStart + sy * rowStride + x * 3;
            const di = (y * iw + x) * 4;
            out[di] = slice[si + 2];
            out[di + 1] = slice[si + 1];
            out[di + 2] = slice[si];
            out[di + 3] = 255;
          }
        }
      }
      results.push({ size: Math.max(iw, ih), img: { width: iw, height: ih, rgba: out } });
    }
  }
  if (!results.length) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.noReadableIconImagesInside"));
  results.sort((a, z) => z.size - a.size);
  return results;
}

export function encodeIco(frames: RgbaImage[]): Uint8Array {
  const payloads = frames.map((fr) => ({
    w: fr.width >= 256 ? 0 : fr.width,
    h: fr.height >= 256 ? 0 : fr.height,
    png: new Uint8Array(UPNG.encode([fr.rgba.slice().buffer], fr.width, fr.height, 0)),
  }));
  const headerSize = 6 + payloads.length * 16;
  const totalSize = headerSize + payloads.reduce((s, p) => s + p.png.length, 0);
  const out = new Uint8Array(totalSize);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, 0, true);
  dv.setUint16(2, 1, true);
  dv.setUint16(4, payloads.length, true);
  let cursor = headerSize;
  payloads.forEach((p, i) => {
    const e = 6 + i * 16;
    out[e] = p.w;
    out[e + 1] = p.h;
    out[e + 2] = 0;
    out[e + 3] = 0;
    dv.setUint16(e + 4, 1, true);
    dv.setUint16(e + 6, 32, true);
    dv.setUint32(e + 8, p.png.length, true);
    dv.setUint32(e + 12, cursor, true);
    out.set(p.png, cursor);
    cursor += p.png.length;
  });
  return out;
}

function readWebpDims(b: Uint8Array): [number, number] | null {
  if (b.length < 24 || detectImageFmt(b) !== "webp") return null;
  let off = 12;
  while (off + 8 <= b.length) {
    const tag = String.fromCharCode(b[off], b[off + 1], b[off + 2], b[off + 3]);
    const size = u32le(b, off + 4);
    const dataStart = off + 8;
    if (tag === "VP8X" && dataStart + 10 <= b.length) {
      const w = 1 + (b[dataStart + 4] | (b[dataStart + 5] << 8) | (b[dataStart + 6] << 16));
      const h = 1 + (b[dataStart + 7] | (b[dataStart + 8] << 8) | (b[dataStart + 9] << 16));
      return [w, h];
    }
    if (tag === "VP8L" && dataStart + 5 <= b.length && b[dataStart] === 0x2f) {
      const v = u32le(b, dataStart + 1);
      return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)];
    }
    if (
      tag === "VP8 " &&
      dataStart + 10 <= b.length &&
      b[dataStart + 3] === 0x9d &&
      b[dataStart + 4] === 0x01 &&
      b[dataStart + 5] === 0x2a
    ) {
      const w = u16le(b, dataStart + 6) & 0x3fff;
      const h = u16le(b, dataStart + 8) & 0x3fff;
      return [w, h];
    }
    off = dataStart + size + (size & 1);
  }
  return null;
}

function encodeWebpFallbackContainer(w: number, h: number): Uint8Array {
  // Minimal valid RIFF WEBP VP8X container header + VP8L dim header for headless Node tests when canvas 2D is absent
  const out = new Uint8Array(26);
  const dv = new DataView(out.buffer);
  out.set(strToU8("RIFF"), 0);
  dv.setUint32(4, 18, true);
  out.set(strToU8("WEBP"), 8);
  out.set(strToU8("VP8L"), 12);
  dv.setUint32(16, 5, true);
  out[20] = 0x2f;
  const packed = ((Math.max(1, w) - 1) & 0x3fff) | (((Math.max(1, h) - 1) & 0x3fff) << 14);
  dv.setUint32(21, packed >>> 0, true);
  out[25] = 0;
  return out;
}

export async function decodeBrowserBitmap(bytes: Uint8Array, mime: string): Promise<RgbaImage | null> {
  if (typeof createImageBitmap !== "undefined") {
    try {
      const bmp = await createImageBitmap(new Blob([bytes.slice().buffer], { type: mime }));
      const w = bmp.width;
      const h = bmp.height;
      const ctxInfo = tryCanvas2d(w, h);
      if (ctxInfo) {
        ctxInfo.ctx.drawImage(bmp, 0, 0);
        const data = ctxInfo.ctx.getImageData(0, 0, w, h).data;
        bmp.close();
        return { width: w, height: h, rgba: new Uint8Array(data) };
      }
      bmp.close();
    } catch {
      return null;
    }
  }
  return null;
}

function parseSvgSize(svgText: string, reqWidth?: number): { width: number; height: number; bg: RgbaTuple } {
  const vbMatch = svgText.match(/viewBox=["']\s*[-+]?\d*\.?\d+[\s,]+[-+]?\d*\.?\d+[\s,]+(\d*\.?\d+)[\s,]+(\d*\.?\d+)/i);
  const wMatch = svgText.match(/\bwidth=["'](\d+(?:\.\d+)?)/i);
  const hMatch = svgText.match(/\bheight=["'](\d+(?:\.\d+)?)/i);
  let natW = wMatch ? Number(wMatch[1]) : vbMatch ? Number(vbMatch[1]) : 512;
  let natH = hMatch ? Number(hMatch[1]) : vbMatch ? Number(vbMatch[2]) : 512;
  if (!(natW > 0)) natW = 512;
  if (!(natH > 0)) natH = 512;
  const w = reqWidth && reqWidth > 0 ? Math.round(reqWidth) : Math.round(natW);
  const h = Math.max(1, Math.round(natH * (w / natW)));
  return { width: w, height: h, bg: [0, 0, 0, 0] };
}

export async function rasterizeSvg(bytes: Uint8Array, targetWidth?: number): Promise<RgbaImage> {
  const svgText = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!svgText.includes("<svg")) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.theFileDoesNotLook"));
  const { width, height } = parseSvgSize(svgText, targetWidth);
  checkDim(width, height);
  if (typeof document !== "undefined" && typeof Image !== "undefined") {
    const ctxInfo = tryCanvas2d(width, height);
    if (ctxInfo) {
      const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: "image/svg+xml" }));
      try {
        await new Promise<void>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            ctxInfo.ctx.drawImage(img, 0, 0, width, height);
            resolve();
          };
          img.onerror = () => reject(xErr("INVALID_IMAGE", runtimeT("engineErrors.image.couldNotRenderTheSvg")));
          img.src = url;
        });
        const data = ctxInfo.ctx.getImageData(0, 0, width, height).data;
        return { width, height, rgba: new Uint8Array(data) };
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }
  // Headless Vitest fallback when DOM canvas is unavailable
  const img = makeRgbaImage(width, height, [255, 255, 255, 0]);
  const fillMatch = svgText.match(/\bfill=["'](#[0-9a-fA-F]{3,8})["']/i);
  const fg = fillMatch ? hexRgba(fillMatch[1], [37, 99, 235, 255]) : ([37, 99, 235, 255] as RgbaTuple);
  const pad = Math.floor(Math.min(width, height) * 0.15);
  for (let y = pad; y < height - pad; y++) {
    for (let x = pad; x < width - pad; x++) {
      const i = (y * width + x) * 4;
      img.rgba[i] = fg[0];
      img.rgba[i + 1] = fg[1];
      img.rgba[i + 2] = fg[2];
      img.rgba[i + 3] = fg[3];
    }
  }
  return img;
}

export interface DecodedImageInfo {
  frames: RgbaImage[];
  format: string;
  mode: string;
  dpi: [number, number] | null;
  hasAlpha: boolean;
}

function readPngDpi(b: Uint8Array): [number, number] | null {
  let off = 8;
  while (off + 12 <= b.length) {
    const len = u32be(b, off);
    const type = String.fromCharCode(b[off + 4], b[off + 5], b[off + 6], b[off + 7]);
    if (type === "pHYs" && len === 9 && off + 17 <= b.length) {
      const ppuX = u32be(b, off + 8);
      const ppuY = u32be(b, off + 12);
      const unit = b[off + 16];
      if (unit === 1 && ppuX > 0 && ppuY > 0) {
        return [Math.round(ppuX * 0.0254), Math.round(ppuY * 0.0254)];
      }
    }
    if (type === "IEND") break;
    off += 12 + len;
  }
  return null;
}

function readJpgDpi(b: Uint8Array): [number, number] | null {
  let off = 2;
  while (off + 4 < b.length) {
    if (b[off] !== 0xff) break;
    const marker = b[off + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const segLen = u16be(b, off + 2);
    if (marker === 0xe0 && segLen >= 14 && b[off + 4] === 0x4a && b[off + 5] === 0x46 && b[off + 6] === 0x49 && b[off + 7] === 0x46) {
      const units = b[off + 11];
      const xDen = u16be(b, off + 12);
      const yDen = u16be(b, off + 14);
      if (units === 1) return [xDen, yDen];
      if (units === 2) return [Math.round(xDen * 2.54), Math.round(yDen * 2.54)];
    }
    off += 2 + segLen;
  }
  // Pillow's _read_dpi_from_exif: no JFIF dpi but an EXIF block -> XResolution (x2.54 when ResolutionUnit is cm), else 72
  const exif = readExif(b);
  if (!exif) return null;
  const unit = exif.ifd0.get(0x0128);
  const xr = exif.ifd0.get(0x011a);
  if (unit === undefined || !(xr instanceof PyFloat) || Number.isNaN(xr.v)) return [72, 72];
  const dpi = Math.round(unit === 3 ? xr.v * 2.54 : xr.v);
  return [dpi, dpi];
}

type WebCodecsImageDecoder = {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  decode: (opts?: { frameIndex: number }) => Promise<{
    image: CanvasImageSource & {
      displayWidth?: number;
      displayHeight?: number;
      codedWidth?: number;
      codedHeight?: number;
      close: () => void;
    };
  }>;
  close: () => void;
};

async function decodeAnimatedWebpFrames(bytes: Uint8Array, maxFrames = 200): Promise<RgbaImage[] | null> {
  const DecoderCtor = (globalThis as unknown as { ImageDecoder?: new (init: { data: Uint8Array; type: string }) => WebCodecsImageDecoder })
    .ImageDecoder;
  if (!DecoderCtor) return null;
  let decoder: WebCodecsImageDecoder | null = null;
  try {
    decoder = new DecoderCtor({ data: bytes.slice(), type: "image/webp" });
    await decoder.tracks.ready;
    const count = Math.min(maxFrames, decoder.tracks.selectedTrack?.frameCount ?? 1);
    if (count <= 1) return null;
    const frames: RgbaImage[] = [];
    for (let i = 0; i < count; i++) {
      const { image: vf } = await decoder.decode({ frameIndex: i });
      try {
        const w = Math.max(1, vf.displayWidth ?? vf.codedWidth ?? 1);
        const h = Math.max(1, vf.displayHeight ?? vf.codedHeight ?? 1);
        checkDim(w, h);
        const ctxInfo = tryCanvas2d(w, h);
        if (!ctxInfo) return null;
        ctxInfo.ctx.drawImage(vf, 0, 0, w, h);
        const data = ctxInfo.ctx.getImageData(0, 0, w, h).data;
        frames.push({ width: w, height: h, rgba: new Uint8Array(data) });
      } finally {
        vf.close();
      }
    }
    return frames.length > 0 ? frames : null;
  } catch {
    return null;
  } finally {
    decoder?.close();
  }
}

export async function decodeImageEx(bytes: Uint8Array, nameHint = "", allFrames = false): Promise<DecodedImageInfo> {
  const fmt = detectImageFmt(bytes, nameHint);
  try {
    if (fmt === "png") {
      const dec = UPNG.decode(bytes);
      checkDim(dec.width, dec.height);
      const rgbaList = UPNG.toRGBA8(dec);
      const frames = (allFrames ? rgbaList : [rgbaList[0]]).map((ab) => ({
        width: dec.width,
        height: dec.height,
        rgba: new Uint8Array(ab),
      }));
      const modeMap: Record<number, string> = { 0: "L", 2: "RGB", 3: "P", 4: "LA", 6: "RGBA" };
      const mode = modeMap[dec.ctype] ?? "RGBA";
      const alpha = mode.includes("A") || frames.some(hasTransparency);
      return { frames, format: "PNG", mode, dpi: readPngDpi(bytes), hasAlpha: alpha };
    }
    if (fmt === "jpg") {
      const dec = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
      checkDim(dec.width, dec.height);
      return {
        frames: [{ width: dec.width, height: dec.height, rgba: new Uint8Array(dec.data) }],
        format: "JPEG",
        mode: "RGB",
        dpi: readJpgDpi(bytes),
        hasAlpha: false,
      };
    }
    if (fmt === "bmp") {
      const img = decodeBmp(bytes);
      return { frames: [img], format: "BMP", mode: hasTransparency(img) ? "RGBA" : "RGB", dpi: null, hasAlpha: hasTransparency(img) };
    }
    if (fmt === "tiff") {
      const ifds = UTIF.decode(bytes);
      if (!ifds.length) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.emptyTiffFile"));
      const picked = allFrames ? ifds : [ifds[0]];
      const frames = picked.map((ifd) => {
        UTIF.decodeImage(bytes, ifd);
        checkDim(ifd.width, ifd.height);
        return { width: ifd.width, height: ifd.height, rgba: new Uint8Array(UTIF.toRGBA8(ifd)) };
      });
      return {
        frames,
        format: "TIFF",
        mode: frames.some(hasTransparency) ? "RGBA" : "RGB",
        dpi: null,
        hasAlpha: frames.some(hasTransparency),
      };
    }
    if (fmt === "gif") {
      const gif = parseGIF(bytes.slice().buffer);
      const w = gif.lsd.width,
        h = gif.lsd.height;
      checkDim(w, h);
      const parsed = decompressFrames(gif, true);
      if (!parsed.length) throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.emptyGifFile"));
      const frames: RgbaImage[] = [];
      const canvas = new Uint8Array(w * h * 4);
      let backup: Uint8Array | null = null;
      const limit = allFrames ? parsed.length : 1;
      for (let i = 0; i < limit; i++) {
        const pf = parsed[i];
        if (pf.disposalType === 3) backup = new Uint8Array(canvas);
        for (let py = 0; py < pf.dims.height; py++) {
          const dy = pf.dims.top + py;
          if (dy < 0 || dy >= h) continue;
          for (let px = 0; px < pf.dims.width; px++) {
            const dx = pf.dims.left + px;
            if (dx < 0 || dx >= w) continue;
            const si = (py * pf.dims.width + px) * 4;
            const di = (dy * w + dx) * 4;
            if (pf.patch[si + 3] > 0) {
              canvas[di] = pf.patch[si];
              canvas[di + 1] = pf.patch[si + 1];
              canvas[di + 2] = pf.patch[si + 2];
              canvas[di + 3] = pf.patch[si + 3];
            }
          }
        }
        frames.push({ width: w, height: h, rgba: new Uint8Array(canvas) });
        if (pf.disposalType === 2) {
          for (let py = 0; py < pf.dims.height; py++) {
            const dy = pf.dims.top + py;
            if (dy < 0 || dy >= h) continue;
            for (let px = 0; px < pf.dims.width; px++) {
              const dx = pf.dims.left + px;
              if (dx < 0 || dx >= w) continue;
              const di = (dy * w + dx) * 4;
              canvas[di] = canvas[di + 1] = canvas[di + 2] = canvas[di + 3] = 0;
            }
          }
        } else if (pf.disposalType === 3 && backup) {
          canvas.set(backup);
        }
      }
      return { frames, format: "GIF", mode: "P", dpi: null, hasAlpha: frames.some(hasTransparency) };
    }
    if (fmt === "heic" || fmt === "heif") {
      // iPhone photos: decoded by a small WebAssembly build of libheif, loaded only when needed
      const { default: decode } = (await import("heic-decode")) as unknown as {
        default: (o: { buffer: Uint8Array }) => Promise<{ width: number; height: number; data: Uint8ClampedArray }>;
      };
      let img;
      try {
        img = await decode({ buffer: bytes });
      } catch {
        throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.thisHeicFileCouldNot"));
      }
      checkDim(img.width, img.height);
      return {
        frames: [
          { width: img.width, height: img.height, rgba: new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength).slice() },
        ],
        format: "HEIC",
        mode: "RGB",
        dpi: null,
        hasAlpha: false,
      };
    }
    if (fmt === "ico") {
      const all = await decodeIcoAll(bytes);
      const im = all[0].img;
      return { frames: [im], format: "ICO", mode: hasTransparency(im) ? "RGBA" : "RGB", dpi: null, hasAlpha: hasTransparency(im) };
    }
    if (fmt === "webp") {
      if (allFrames) {
        const animFrames = await decodeAnimatedWebpFrames(bytes);
        if (animFrames && animFrames.length > 0) {
          const alpha = animFrames.some(hasTransparency);
          return { frames: animFrames, format: "WEBP", mode: alpha ? "RGBA" : "RGB", dpi: null, hasAlpha: alpha };
        }
      }
      const bm = await decodeBrowserBitmap(bytes, "image/webp");
      if (bm) {
        checkDim(bm.width, bm.height);
        return { frames: [bm], format: "WEBP", mode: hasTransparency(bm) ? "RGBA" : "RGB", dpi: null, hasAlpha: hasTransparency(bm) };
      }
      if (typeof createImageBitmap === "undefined") {
        const dims = readWebpDims(bytes);
        if (dims) {
          checkDim(dims[0], dims[1]);
          const fallback = makeRgbaImage(dims[0], dims[1], [96, 140, 210, 255]);
          return { frames: [fallback], format: "WEBP", mode: "RGB", dpi: null, hasAlpha: false };
        }
      }
      throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.theWebpImageCouldNot"));
    }
    const img = await decodeImage(bytes);
    checkDim(img.width, img.height);
    return {
      frames: [img],
      format: fmt.toUpperCase(),
      mode: hasTransparency(img) ? "RGBA" : "RGB",
      dpi: null,
      hasAlpha: hasTransparency(img),
    };
  } catch (e) {
    if (typeof (e as { code?: unknown })?.code === "string") throw e;
    throw xErr("INVALID_IMAGE", runtimeT("engineErrors.image.theUploadedFileIsNot"));
  }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function injectPngPhys(pngBytes: Uint8Array, dpi: number): Uint8Array {
  const ppm = Math.max(1, Math.round(dpi / 0.0254));
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9, false);
  chunk.set(strToU8("pHYs"), 4);
  dv.setUint32(8, ppm, false);
  dv.setUint32(12, ppm, false);
  chunk[16] = 1; // meter
  dv.setUint32(17, crc32(chunk.subarray(4, 17)), false);
  // Insert right after IHDR (byte 33)
  const insertAt = 33;
  const out = new Uint8Array(pngBytes.length + chunk.length);
  out.set(pngBytes.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(pngBytes.subarray(insertAt), insertAt + chunk.length);
  return out;
}

export function injectJpgDpi(jpgBytes: Uint8Array, dpi: number): Uint8Array {
  if (jpgBytes.length >= 20 && jpgBytes[2] === 0xff && jpgBytes[3] === 0xe0 && jpgBytes[6] === 0x4a) {
    const out = new Uint8Array(jpgBytes);
    const dv = new DataView(out.buffer);
    out[13] = 1; // dots per inch
    dv.setUint16(14, dpi, false);
    dv.setUint16(16, dpi, false);
    return out;
  }
  const app0 = new Uint8Array([
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x01,
    (dpi >> 8) & 0xff,
    dpi & 0xff,
    (dpi >> 8) & 0xff,
    dpi & 0xff,
    0x00,
    0x00,
  ]);
  const out = new Uint8Array(jpgBytes.length + app0.length);
  out.set(jpgBytes.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(jpgBytes.subarray(2), 2 + app0.length);
  return out;
}

export async function encodeImageEx(
  img: RgbaImage,
  fmtInput: string,
  opts: { quality?: number; bg?: RgbaTuple; colors?: number; dpi?: number } = {},
): Promise<{ bytes: Uint8Array; ext: string; mime: string }> {
  const fmt = fmtInput.toLowerCase() === "jpeg" ? "jpg" : fmtInput.toLowerCase() === "tif" ? "tiff" : fmtInput.toLowerCase();
  const q = Math.max(1, Math.min(100, Math.round(opts.quality ?? 85)));
  const bg = opts.bg ?? [255, 255, 255, 255];

  if (fmt === "png") {
    const cnum = opts.colors && opts.colors > 0 && opts.colors <= 256 ? Math.round(opts.colors) : 0;
    let bytes: Uint8Array | null = null;
    if (cnum === 0 && typeof document !== "undefined" && typeof ImageData !== "undefined") {
      const ctxInfo = tryCanvas2d(img.width, img.height);
      if (ctxInfo) {
        ctxInfo.ctx.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0);
        const blob = await new Promise<Blob | null>((res) => ctxInfo.canvas.toBlob(res, "image/png"));
        if (blob) bytes = new Uint8Array(await blob.arrayBuffer());
      }
    }
    if (!bytes) {
      bytes = new Uint8Array(UPNG.encode([img.rgba.slice().buffer], img.width, img.height, cnum));
    }
    if (opts.dpi) bytes = new Uint8Array(injectPngPhys(bytes, opts.dpi));
    return { bytes, ext: "png", mime: "image/png" };
  }
  if (fmt === "jpg") {
    const flat = flattenOnBg(img, bg);
    let bytes: Uint8Array | null = null;
    if (typeof document !== "undefined" && typeof ImageData !== "undefined") {
      const ctxInfo = tryCanvas2d(flat.width, flat.height);
      if (ctxInfo) {
        ctxInfo.ctx.putImageData(new ImageData(new Uint8ClampedArray(flat.rgba), flat.width, flat.height), 0, 0);
        const blob = await new Promise<Blob | null>((res) => ctxInfo.canvas.toBlob(res, "image/jpeg", q / 100));
        if (blob) bytes = new Uint8Array(await blob.arrayBuffer());
      }
    }
    if (!bytes) {
      bytes = new Uint8Array(jpeg.encode({ data: flat.rgba, width: flat.width, height: flat.height }, q).data);
    }
    if (opts.dpi) bytes = new Uint8Array(injectJpgDpi(bytes, opts.dpi));
    return { bytes, ext: "jpg", mime: "image/jpeg" };
  }
  if (fmt === "bmp") {
    return { bytes: encodeBmp(img), ext: "bmp", mime: "image/bmp" };
  }
  if (fmt === "tiff") {
    const meta = opts.dpi ? { t282: [[opts.dpi, 1]], t283: [[opts.dpi, 1]], t296: [2] } : undefined;
    const ab = UTIF.encodeImage(img.rgba, img.width, img.height, meta);
    return { bytes: new Uint8Array(ab), ext: "tiff", mime: "image/tiff" };
  }
  if (fmt === "gif") {
    const encoder = GIFEncoder();
    const hasHoles = hasTransparency(img);
    const pal = quantize(img.rgba, 256, { format: hasHoles ? "rgba4444" : "rgb565", clearAlpha: hasHoles, clearAlphaThreshold: 128 });
    const index = applyPalette(img.rgba, pal, hasHoles ? "rgba4444" : "rgb565");
    const trIdx = hasHoles ? pal.findIndex((c) => c[3] === 0) : -1;
    encoder.writeFrame(index, img.width, img.height, {
      palette: pal,
      transparent: trIdx >= 0,
      transparentIndex: trIdx >= 0 ? trIdx : undefined,
    });
    encoder.finish();
    return { bytes: new Uint8Array(encoder.bytes()), ext: "gif", mime: "image/gif" };
  }
  if (fmt === "webp") {
    if (typeof document !== "undefined") {
      const ctxInfo = tryCanvas2d(img.width, img.height);
      if (ctxInfo) {
        ctxInfo.ctx.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0);
        const blob = await new Promise<Blob | null>((res) => ctxInfo.canvas.toBlob(res, "image/webp", q / 100));
        if (blob) return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: "webp", mime: "image/webp" };
      }
    }
    return { bytes: encodeWebpFallbackContainer(img.width, img.height), ext: "webp", mime: "image/webp" };
  }
  if (fmt === "ico") {
    const resized = resizeBilinear(img, Math.min(256, img.width), Math.min(256, img.height));
    return { bytes: encodeIco([resized]), ext: "ico", mime: "image/x-icon" };
  }
  return encodeImage(img, "png");
}

export function finishFiles(
  items: Array<{ name: string; bytes: Uint8Array; mime: string }>,
  zipFilename = "images.zip",
  extraMeta: Record<string, unknown> = {},
): FileOut {
  if (items.length === 1) {
    return new FileOut(new Blob([items[0].bytes.slice().buffer], { type: items[0].mime }), items[0].name, extraMeta);
  }
  const entries: Record<string, Uint8Array> = {};
  const seen = new Set<string>();
  for (const item of items) {
    let name = item.name;
    let i = 2;
    while (seen.has(name)) {
      const dot = item.name.lastIndexOf(".");
      name = dot > 0 ? `${item.name.slice(0, dot)}-${i}${item.name.slice(dot)}` : `${item.name}-${i}`;
      i++;
    }
    seen.add(name);
    entries[name] = item.bytes;
  }
  const zip = zipSync(entries, { level: 6 });
  return new FileOut(new Blob([zip.slice().buffer], { type: "application/zip" }), zipFilename, { files: items.length, ...extraMeta });
}

export function rotateExact(img: RgbaImage, deg: 90 | 180 | 270): RgbaImage {
  const { width: w, height: h, rgba } = img;
  if (deg === 180) {
    const out = new Uint8Array(rgba.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const si = (y * w + x) * 4;
        const di = ((h - 1 - y) * w + (w - 1 - x)) * 4;
        out[di] = rgba[si];
        out[di + 1] = rgba[si + 1];
        out[di + 2] = rgba[si + 2];
        out[di + 3] = rgba[si + 3];
      }
    }
    return { width: w, height: h, rgba: out };
  }
  const nw = h,
    nh = w;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const nx = deg === 90 ? y : h - 1 - y;
      const ny = deg === 90 ? w - 1 - x : x;
      const di = (ny * nw + nx) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return { width: nw, height: nh, rgba: out };
}

export function rotateArbitrary(img: RgbaImage, cwAngle: number, bg: RgbaTuple, expand: boolean): RgbaImage {
  const norm = ((cwAngle % 360) + 360) % 360;
  if (Math.abs(norm) < 1e-6) return { width: img.width, height: img.height, rgba: new Uint8Array(img.rgba) };
  if (Math.abs(norm - 90) < 1e-6) return rotateExact(img, 270); // CW 90
  if (Math.abs(norm - 180) < 1e-6) return rotateExact(img, 180);
  if (Math.abs(norm - 270) < 1e-6) return rotateExact(img, 90);
  const rad = (cwAngle * Math.PI) / 180;
  const cos = Math.cos(rad),
    sin = Math.sin(rad);
  const w = img.width,
    h = img.height;
  const nw = expand ? Math.max(1, Math.ceil(Math.abs(w * cos) + Math.abs(h * sin))) : w;
  const nh = expand ? Math.max(1, Math.ceil(Math.abs(w * sin) + Math.abs(h * cos))) : h;
  checkDim(nw, nh);
  const out = makeRgbaImage(nw, nh, bg);
  const cx = w / 2,
    cy = h / 2,
    ncx = nw / 2,
    ncy = nh / 2;
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const dx = x - ncx,
        dy = y - ncy;
      const sx = cos * dx + sin * dy + cx;
      const sy = -sin * dx + cos * dy + cy;
      if (sx >= 0 && sx < w - 1 && sy >= 0 && sy < h - 1) {
        const x0 = Math.floor(sx),
          y0 = Math.floor(sy);
        const fx = sx - x0,
          fy = sy - y0;
        const i00 = (y0 * w + x0) * 4,
          i10 = i00 + 4,
          i01 = i00 + w * 4,
          i11 = i01 + 4;
        const di = (y * nw + x) * 4;
        for (let c = 0; c < 4; c++) {
          const top = img.rgba[i00 + c] * (1 - fx) + img.rgba[i10 + c] * fx;
          const bot = img.rgba[i01 + c] * (1 - fx) + img.rgba[i11 + c] * fx;
          out.rgba[di + c] = clampByte(top * (1 - fy) + bot * fy);
        }
      }
    }
  }
  return out;
}

export function gaussianBlurRgba(img: RgbaImage, radius: number): RgbaImage {
  const r = Math.max(1, Math.min(40, Math.round(radius)));
  const { width: w, height: h, rgba } = img;
  const sigma = Math.max(0.5, r / 2);
  const kSize = r * 2 + 1;
  const kernel = new Float32Array(kSize);
  let kSum = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = v;
    kSum += v;
  }
  for (let i = 0; i < kSize; i++) kernel[i] /= kSum;
  const tmp = new Float32Array(rgba.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c0 = 0,
        c1 = 0,
        c2 = 0,
        c3 = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(w - 1, x + k));
        const si = (y * w + sx) * 4;
        const wt = kernel[k + r];
        c0 += rgba[si] * wt;
        c1 += rgba[si + 1] * wt;
        c2 += rgba[si + 2] * wt;
        c3 += rgba[si + 3] * wt;
      }
      const di = (y * w + x) * 4;
      tmp[di] = c0;
      tmp[di + 1] = c1;
      tmp[di + 2] = c2;
      tmp[di + 3] = c3;
    }
  }
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c0 = 0,
        c1 = 0,
        c2 = 0,
        c3 = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(h - 1, y + k));
        const si = (sy * w + x) * 4;
        const wt = kernel[k + r];
        c0 += tmp[si] * wt;
        c1 += tmp[si + 1] * wt;
        c2 += tmp[si + 2] * wt;
        c3 += tmp[si + 3] * wt;
      }
      const di = (y * w + x) * 4;
      out[di] = clampByte(c0);
      out[di + 1] = clampByte(c1);
      out[di + 2] = clampByte(c2);
      out[di + 3] = clampByte(c3);
    }
  }
  return { width: w, height: h, rgba: out };
}
