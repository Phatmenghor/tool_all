/* Shared decode/encode & raster helpers for gif-animation-tools (port of gif_common.py). */
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { decompressFrames, parseGIF } from "gifuct-js";
import UPNG from "upng-js";
import { decodeImage, encodeImage, makeRgbaImage, resizeBilinear, type RgbaImage } from "../shared/img-canvas";
import { xErr } from "../shared/xkit";

export const MAX_FRAMES = 300;
export const MAX_SIDE = 2048;
export const MAX_FRAME_PX = 4_000_000;
export const MIN_MS = 20;

export type RgbaTuple = [number, number, number, number];

export interface AnimData {
  frames: RgbaImage[];
  durs: number[];
  loop: number | null;
  rawPaletteSizes: number[];
  rawTransparentFlags: boolean[];
  format: string;
}

export function hexRgba(value: unknown, def: RgbaTuple = [0, 0, 0, 255]): RgbaTuple {
  const s = String(value ?? "").trim().replace(/^#/, "");
  if (!s) return def;
  const h = s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s;
  if (h.length !== 6 && h.length !== 8) {
    throw xErr("INVALID_COLOR", `'${String(value).slice(0, 20)}' is not a colour. Use HEX like #FF8800.`);
  }
  if (!/^[0-9a-fA-F]+$/.test(h)) {
    throw xErr("INVALID_COLOR", `'${String(value).slice(0, 20)}' is not a colour. Use HEX like #FF8800.`);
  }
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255,
  ];
}

export function checkSize(w: number, h: number): void {
  if (w < 1 || h < 1 || w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_FRAME_PX) {
    throw xErr("IMAGE_TOO_LARGE", `Frames can be at most ${MAX_SIDE} px on a side and ${MAX_FRAME_PX / 1_000_000} million pixels (${w}x${h} is too large).`);
  }
}

function isGifBytes(b: Uint8Array): boolean {
  return b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46;
}

function isPngBytes(b: Uint8Array): boolean {
  return b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
}

export async function loadAnim(data: Uint8Array, maxFrames = MAX_FRAMES): Promise<AnimData> {
  if (isGifBytes(data)) {
    try {
      const gif = parseGIF(data.slice().buffer);
      const w = gif.lsd.width, h = gif.lsd.height;
      checkSize(w, h);
      const parsedFrames = decompressFrames(gif, true);
      if (!parsedFrames.length) throw xErr("INVALID_IMAGE", "The animation could not be read.");
      if (parsedFrames.length > maxFrames) {
        throw xErr("TOO_MANY_FRAMES", `This animation has ${parsedFrames.length} frames. The limit is ${maxFrames}.`);
      }
      let loop: number | null = null;
      for (const blk of gif.frames as Array<{ application?: { id?: string; blocks?: number[] } }>) {
        if (blk.application && blk.application.id?.startsWith("NETSCAPE") && blk.application.blocks?.length) {
          const b = blk.application.blocks;
          if (b.length >= 3) loop = b[1] | (b[2] << 8);
        }
      }
      const frames: RgbaImage[] = [];
      const durs: number[] = [];
      const rawPaletteSizes: number[] = [];
      const rawTransparentFlags: boolean[] = [];

      const canvas = new Uint8Array(w * h * 4);
      let prevBackup: Uint8Array | null = null;
      for (const pf of parsedFrames) {
        const { left, top, width: pw, height: ph } = pf.dims;
        if (pf.disposalType === 3) prevBackup = new Uint8Array(canvas);
        const patch = pf.patch;
        for (let py = 0; py < ph; py++) {
          const dy = top + py;
          if (dy < 0 || dy >= h) continue;
          for (let px = 0; px < pw; px++) {
            const dx = left + px;
            if (dx < 0 || dx >= w) continue;
            const si = (py * pw + px) * 4;
            const di = (dy * w + dx) * 4;
            if (patch[si + 3] > 0) {
              canvas[di] = patch[si];
              canvas[di + 1] = patch[si + 1];
              canvas[di + 2] = patch[si + 2];
              canvas[di + 3] = patch[si + 3];
            }
          }
        }
        frames.push({ width: w, height: h, rgba: new Uint8Array(canvas) });
        durs.push(Math.max(MIN_MS, pf.delay || 100));
        rawPaletteSizes.push(pf.colorTable?.length || gif.gct?.length || 0);
        rawTransparentFlags.push(pf.transparentIndex !== undefined && pf.transparentIndex >= 0);

        if (pf.disposalType === 2) {
          for (let py = 0; py < ph; py++) {
            const dy = top + py;
            if (dy < 0 || dy >= h) continue;
            for (let px = 0; px < pw; px++) {
              const dx = left + px;
              if (dx < 0 || dx >= w) continue;
              const di = (dy * w + dx) * 4;
              canvas[di] = canvas[di + 1] = canvas[di + 2] = canvas[di + 3] = 0;
            }
          }
        } else if (pf.disposalType === 3 && prevBackup) {
          canvas.set(prevBackup);
        }
      }
      return { frames, durs, loop, rawPaletteSizes, rawTransparentFlags, format: "GIF" };
    } catch (e) {
      if (typeof (e as { code?: unknown })?.code === "string") throw e;
      throw xErr("INVALID_IMAGE", "The animation could not be read.");
    }
  }
  if (isPngBytes(data)) {
    try {
      const dec = UPNG.decode(data);
      checkSize(dec.width, dec.height);
      const rgbaFrames = UPNG.toRGBA8(dec);
      if (rgbaFrames.length > maxFrames) {
        throw xErr("TOO_MANY_FRAMES", `This animation has ${rgbaFrames.length} frames. The limit is ${maxFrames}.`);
      }
      const frames = rgbaFrames.map((ab) => ({ width: dec.width, height: dec.height, rgba: new Uint8Array(ab) }));
      const durs = rgbaFrames.map((_, i) => Math.max(MIN_MS, dec.frames?.[i]?.delay || 100));
      return {
        frames,
        durs,
        loop: 0,
        rawPaletteSizes: frames.map(() => 0),
        rawTransparentFlags: frames.map(() => false),
        format: "PNG",
      };
    } catch (e) {
      if (typeof (e as { code?: unknown })?.code === "string") throw e;
      throw xErr("INVALID_IMAGE", "The animation could not be read.");
    }
  }
  const single = await decodeImage(data);
  checkSize(single.width, single.height);
  return {
    frames: [single],
    durs: [100],
    loop: null,
    rawPaletteSizes: [0],
    rawTransparentFlags: [false],
    format: "?",
  };
}

export async function loadStills(files: Array<{ name: string; bytes: Uint8Array }>, maxSide: number, fit = "contain", bg: RgbaTuple = [255, 255, 255, 0]): Promise<RgbaImage[]> {
  const ims: RgbaImage[] = [];
  for (const f of files) {
    if (isGifBytes(f.bytes)) {
      const a = await loadAnim(f.bytes, 100);
      ims.push(a.frames[0]);
    } else {
      ims.push(await decodeImage(f.bytes));
    }
  }
  const w0 = ims[0].width, h0 = ims[0].height;
  const scale = Math.min(1.0, maxSide / Math.max(w0, h0));
  const cw = Math.max(1, Math.round(w0 * scale)), ch = Math.max(1, Math.round(h0 * scale));
  checkSize(cw, ch);
  return ims.map((im) => {
    if (fit === "stretch") return resizeBilinear(im, cw, ch);
    const canvas = makeRgbaImage(cw, ch, bg);
    const s = fit === "cover" ? Math.max(cw / im.width, ch / im.height) : Math.min(cw / im.width, ch / im.height);
    const r = resizeBilinear(im, Math.max(1, Math.round(im.width * s)), Math.max(1, Math.round(im.height * s)));
    const sx0 = r.width > cw ? Math.floor((r.width - cw) / 2) : 0;
    const sy0 = r.height > ch ? Math.floor((r.height - ch) / 2) : 0;
    const dx0 = Math.max(0, Math.floor((cw - r.width) / 2));
    const dy0 = Math.max(0, Math.floor((ch - r.height) / 2));
    const drawW = Math.min(cw, r.width);
    const drawH = Math.min(ch, r.height);
    for (let y = 0; y < drawH; y++) {
      for (let x = 0; x < drawW; x++) {
        const si = ((sy0 + y) * r.width + (sx0 + x)) * 4;
        const di = ((dy0 + y) * cw + (dx0 + x)) * 4;
        const sa = r.rgba[si + 3] / 255;
        const da = canvas.rgba[di + 3] / 255;
        const outA = sa + da * (1 - sa);
        if (outA <= 0) continue;
        for (let c = 0; c < 3; c++) {
          canvas.rgba[di + c] = Math.round((r.rgba[si + c] * sa + canvas.rgba[di + c] * da * (1 - sa)) / outA);
        }
        canvas.rgba[di + 3] = Math.round(outA * 255);
      }
    }
    return canvas;
  });
}

export function encodeGifBytes(frames: RgbaImage[], durs: number[], loop: number | null = 0, colors = 256): Uint8Array {
  if (!frames.length) throw xErr("NO_FRAMES", "There are no frames to save.");
  const encoder = GIFEncoder();
  const hasHoles = frames.some((fr) => {
    for (let i = 3; i < fr.rgba.length; i += 4) if (fr.rgba[i] < 128) return true;
    return false;
  });
  frames.forEach((fr, idx) => {
    const palette = quantize(fr.rgba, Math.max(2, Math.min(256, colors)), {
      format: hasHoles ? "rgba4444" : "rgb565",
      clearAlpha: hasHoles,
      clearAlphaThreshold: 128,
    });
    const index = applyPalette(fr.rgba, palette, hasHoles ? "rgba4444" : "rgb565");
    let trIdx = -1;
    if (hasHoles) {
      trIdx = palette.findIndex((c) => c[3] === 0);
    }
    encoder.writeFrame(index, fr.width, fr.height, {
      palette,
      delay: durs[idx] ?? 100,
      repeat: idx === 0 && loop !== null ? loop : undefined,
      transparent: trIdx >= 0,
      transparentIndex: trIdx >= 0 ? trIdx : undefined,
      dispose: hasHoles ? 2 : 1,
    });
  });
  encoder.finish();
  return new Uint8Array(encoder.bytes());
}

export function parseFrameList(spec: string, n: number): number[] {
  const s = (spec || "all").trim().toLowerCase();
  if (!s || s === "all" || s === "*") return Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  const seen = new Set<number>();
  for (const part of s.replace(/\s+/g, "").split(",").filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) throw xErr("INVALID_RANGE", `'${part.slice(0, 20)}' is not a frame number or range such as 3-7.`);
    const lo = Number(m[1]), hi = m[2] ? Number(m[2]) : lo;
    if (lo < 1 || hi < lo || hi > n) {
      throw xErr("INVALID_RANGE", `Frame numbers must be between 1 and ${n} (this animation has ${n} frames).`);
    }
    for (let i = lo - 1; i < hi; i++) {
      if (!seen.has(i)) { seen.add(i); out.push(i); }
    }
  }
  return out;
}

export async function encodePngBytes(img: RgbaImage): Promise<Uint8Array> {
  return (await encodeImage(img, "png")).bytes;
}

export function encodeApngBytes(frames: RgbaImage[], durs: number[]): Uint8Array {
  return new Uint8Array(UPNG.encode(frames.map((f) => f.rgba.slice().buffer), frames[0].width, frames[0].height, 0, durs));
}
