/* Video to animated GIF: samples frames at the chosen rate, builds one shared colour palette and writes the GIF.
 * Dithering (ordered "bayer" or error-spreading "sierra2_4a") hides banding in smooth gradients. */
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { choice } from "../shared/report";
import type { ReportEngine } from "../shared/report";
import { vk } from "./kh";
import { fmtTime, loadMedia, needFiles, num, openVideo, outFile, parseTime, sizeLabel, stem, videoError } from "./common";
import { runtimeT } from "@/i18n/runtime";

const MAX_FRAMES = 450;

/** One-tap looks: they replace the size, speed and colour boxes. */
const LOOKS: Record<string, { width: number; fps: number; colors: number; dither: string }> = {
  chat: { width: 320, fps: 10, colors: 64, dither: "bayer" },
  social: { width: 480, fps: 15, colors: 128, dither: "bayer" },
  sharp: { width: 720, fps: 20, colors: 256, dither: "sierra2_4a" },
};
const RATIOS: Record<string, number> = { "1:1": 1, "16:9": 16 / 9, "9:16": 9 / 16, "4:3": 4 / 3, "3:4": 3 / 4 };

/** True when two frames show the same picture: fewer than 0.3% of the sampled pixels changed noticeably, so even a small moving object keeps its frame. */
function similar(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  let changed = 0;
  let n = 0;
  for (let i = 0; i < a.length; i += 8) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) changed++;
    n++;
  }
  return changed / n < 0.003;
}
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** rgb565 value -> nearest palette index, so every pixel is a table lookup. */
function buildLookup(palette: number[][]): Uint8Array {
  const lut = new Uint8Array(65536);
  for (let v = 0; v < 65536; v++) {
    const r = (((v >> 11) & 31) * 255) / 31;
    const g = (((v >> 5) & 63) * 255) / 63;
    const b = ((v & 31) * 255) / 31;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i];
      const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    lut[v] = best;
  }
  return lut;
}

const idx565 = (r: number, g: number, b: number) =>
  ((Math.min(255, Math.max(0, r)) >> 3) << 11) | ((Math.min(255, Math.max(0, g)) >> 2) << 5) | (Math.min(255, Math.max(0, b)) >> 3);

function mapFrame(rgba: Uint8ClampedArray, w: number, h: number, palette: number[][], lut: Uint8Array, dither: string): Uint8Array {
  const out = new Uint8Array(w * h);
  if (dither === "none") return applyPalette(rgba, palette, "rgb565");
  if (dither === "bayer") {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const t = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 24;
        out[y * w + x] = lut[idx565(rgba[o] + t, rgba[o + 1] + t, rgba[o + 2] + t)];
      }
    return out;
  }
  // Sierra Lite: spread the colour error to the right (2/4) and the row below (1/4 left, 1/4 under)
  const err = new Float32Array((w + 2) * 2 * 3);
  let cur = 0;
  for (let y = 0; y < h; y++) {
    const nxt = 1 - cur;
    const rowC = cur * (w + 2) * 3;
    const rowN = nxt * (w + 2) * 3;
    err.fill(0, rowN, rowN + (w + 2) * 3);
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const e = rowC + (x + 1) * 3;
      const r = rgba[o] + err[e];
      const g = rgba[o + 1] + err[e + 1];
      const b = rgba[o + 2] + err[e + 2];
      const i = lut[idx565(r, g, b)];
      out[y * w + x] = i;
      const p = palette[i];
      const er = r - p[0],
        eg = g - p[1],
        eb = b - p[2];
      err[e + 3] += er * 0.5;
      err[e + 4] += eg * 0.5;
      err[e + 5] += eb * 0.5;
      const dl = rowN + x * 3;
      err[dl] += er * 0.25;
      err[dl + 1] += eg * 0.25;
      err[dl + 2] += eb * 0.25;
      err[dl + 3] += er * 0.25;
      err[dl + 4] += eg * 0.25;
      err[dl + 5] += eb * 0.25;
    }
    cur = nxt;
  }
  return out;
}

export const videoToGif: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const start = parseTime(o.start, "Start time", 0) ?? 0;
  if (start >= info.duration)
    throw videoError("INVALID_RANGE", runtimeT("engineErrors.video.theStartTimeIsAfterThe", { fmtTime: fmtTime(info.duration) }));
  const length = Math.min(Math.max(0.5, num(o.duration, 5)), 30, info.duration - start);
  const speed = Math.min(4, Math.max(0.25, num(o.speed, 1)));
  const look = LOOKS[String(o.preset ?? "custom")];
  const fps = look?.fps ?? Math.min(30, Math.max(1, Math.round(num(o.fps, 12))));
  const outLength = length / speed;
  const frames = Math.max(1, Math.floor(outLength * fps));
  if (frames > MAX_FRAMES)
    throw videoError(
      "TOO_MANY_FRAMES",
      runtimeT("engineErrors.video.fpsForSIsFramesThe", { fps, outLength: outLength.toFixed(1), frames, MAX_FRAMES }),
    );
  const crop = RATIOS[String(o.crop ?? "original")];
  const srcRatio = crop ?? info.width / info.height;
  const width = Math.max(
    2,
    Math.min(look?.width ?? Math.round(num(o.width, 480)), crop ? Math.min(info.width, Math.round(info.height * srcRatio)) : info.width),
  );
  const height = Math.max(2, Math.round(width / srcRatio));
  const dither = look?.dither ?? choice(o, "dither", ["bayer", "sierra2_4a", "none"] as const, "bayer");
  const maxColors = look?.colors ?? Math.min(256, Math.max(16, Math.round(num(o.colors, 256))));
  const flag = (v: unknown) => v === true || v === "true";
  const boomerang = flag(o.boomerang);

  const vt = (await info.input.getPrimaryVideoTrack())!;
  const sink = new mb.CanvasSink(vt, { width, height, fit: crop ? "cover" : "fill" });
  const times = Array.from({ length: frames }, (_, i) => start + (i / fps) * speed);
  const grabber = new OffscreenCanvas(width, height);
  const gctx = grabber.getContext("2d", { willReadFrequently: true })!;
  const rgbaFrames: Uint8ClampedArray[] = [];
  let i = 0;
  for await (const wc of sink.canvasesAtTimestamps(times)) {
    if (wc) {
      gctx.clearRect(0, 0, width, height);
      gctx.drawImage(wc.canvas, 0, 0, width, height);
      rgbaFrames.push(gctx.getImageData(0, 0, width, height).data);
    } else if (rgbaFrames.length) rgbaFrames.push(rgbaFrames[rgbaFrames.length - 1]);
    onProgress?.(Math.round((++i / frames) * 55), vk("reading frames"));
  }
  if (!rgbaFrames.length) throw videoError("NO_FRAMES", runtimeT("engineErrors.video.noPicturesCouldBeReadFrom"));

  // one palette for the whole GIF (built from up to 8 evenly spaced frames) keeps colours steady between frames
  const pick = Array.from(
    { length: Math.min(8, rgbaFrames.length) },
    (_, k) => rgbaFrames[Math.floor((k * rgbaFrames.length) / Math.min(8, rgbaFrames.length))],
  );
  const sample = new Uint8ClampedArray(pick.reduce((s, f) => s + f.length, 0));
  let at = 0;
  for (const f of pick) {
    sample.set(f, at);
    at += f.length;
  }
  const palette = quantize(sample, maxColors, { format: "rgb565" });
  const lut = dither === "none" ? new Uint8Array(0) : buildLookup(palette);

  const gif = GIFEncoder();
  const delay = Math.round(1000 / fps);
  const loop = o.loop === undefined ? true : flag(o.loop);
  // frames that barely change are merged into the one before them, which keeps the timing and shrinks the file
  let steps = rgbaFrames.map((d) => ({ d, ms: delay }));
  if (flag(o.skip_similar)) {
    steps = steps.reduce<typeof steps>((acc, f) => {
      const last = acc[acc.length - 1];
      if (last && similar(last.d, f.d)) last.ms += f.ms;
      else acc.push({ ...f });
      return acc;
    }, []);
  }
  if (flag(o.reverse)) steps = steps.reverse();
  const sequence = boomerang && steps.length > 2 ? [...steps, ...steps.slice(1, -1).reverse()] : steps;
  for (let k = 0; k < sequence.length; k++) {
    gif.writeFrame(mapFrame(sequence[k].d, width, height, palette, lut, dither), width, height, {
      palette: k === 0 ? palette : undefined,
      delay: sequence[k].ms,
      repeat: loop ? 0 : -1,
    });
    onProgress?.(55 + Math.round(((k + 1) / sequence.length) * 43), vk("building the GIF"));
    if (k % 6 === 5) await new Promise((r) => setTimeout(r, 0));
  }
  gif.finish();
  const blob = new Blob([gif.bytes().slice().buffer], { type: "image/gif" });
  return outFile(blob, `${stem(file.name)}.gif`, {
    frames: sequence.length,
    size: `${width} x ${height}`,
    length: `${(sequence.reduce((t, f) => t + f.ms, 0) / 1000).toFixed(1)} s`,
    file: sizeLabel(blob.size),
  });
};
