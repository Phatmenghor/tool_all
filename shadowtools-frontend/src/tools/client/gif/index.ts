/* 19 GIF & Animation Tools (port of gif_tools.py; animated-webp-maker remains SERVER_PYTHON). */
import { decompressFrames, parseGIF } from "gifuct-js";
import JSZip from "jszip";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/gif-animation-tools.json";
import { cropImage, makeRgbaImage, resizeBilinear, type RgbaImage } from "../shared/img-canvas";
import { FileOut } from "../shared/report";
import { asciiName, asciiStem, needInputs } from "../shared/tabular";
import { xErr, xkitEngine } from "../shared/xkit";
import {
  checkSize,
  encodeApngBytes,
  encodeGifBytes,
  encodePngBytes,
  hexRgba,
  loadAnim,
  loadStills,
  MAX_FRAMES,
  MIN_MS,
  parseFrameList,
  type AnimData,
} from "./common";

const STILLS_EXT = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
const ANIM_EXT = [".gif", ".webp"];

function gifResult(
  srcName: string,
  a: AnimData,
  suffix: string,
  loopOpt: number | null | "keep" = "keep",
  colors = 256,
  extraMeta?: Record<string, unknown>,
): FileOut {
  const lp = loopOpt === "keep" ? a.loop : loopOpt;
  const data = encodeGifBytes(a.frames, a.durs, lp, colors);
  const meta: Record<string, unknown> = {
    frames: a.frames.length,
    width: a.frames[0].width,
    height: a.frames[0].height,
    totalMs: a.durs.reduce((s, d) => s + d, 0),
    ...extraMeta,
  };
  return new FileOut(new Blob([data.slice().buffer], { type: "image/gif" }), `${asciiStem(srcName, "animation")}-${suffix}.gif`, meta);
}

function blendFrames(a: RgbaImage, b: RgbaImage, t: number): RgbaImage {
  const out = new Uint8Array(a.rgba.length);
  const u = 1 - t;
  for (let i = 0; i < out.length; i++) out[i] = Math.round(a.rgba[i] * u + b.rgba[i] * t);
  return { width: a.width, height: a.height, rgba: out };
}

function rotateRgba(src: RgbaImage, deg: number): RgbaImage {
  const { width: w, height: h, rgba } = src;
  if (deg === 0) return src;
  if (deg === 180) {
    const out = new Uint8Array(rgba.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const si = (y * w + x) * 4;
        const di = ((h - 1 - y) * w + (w - 1 - x)) * 4;
        out.set(rgba.subarray(si, si + 4), di);
      }
    }
    return { width: w, height: h, rgba: out };
  }
  const cw = h, ch = w;
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = deg === 90 ? h - 1 - y : y;
      const ny = deg === 90 ? x : w - 1 - x;
      const si = (y * w + x) * 4;
      const di = (ny * cw + nx) * 4;
      out.set(rgba.subarray(si, si + 4), di);
    }
  }
  return { width: cw, height: ch, rgba: out };
}

function flipRgba(src: RgbaImage, horiz: boolean, vert: boolean): RgbaImage {
  const { width: w, height: h, rgba } = src;
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < h; y++) {
    const sy = vert ? h - 1 - y : y;
    for (let x = 0; x < w; x++) {
      const sx = horiz ? w - 1 - x : x;
      out.set(rgba.subarray((sy * w + sx) * 4, (sy * w + sx) * 4 + 4), (y * w + x) * 4);
    }
  }
  return { width: w, height: h, rgba: out };
}

function floodFromEdges(hit: Uint8Array, w: number, h: number): Uint8Array {
  const keep = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + (w - 1)); }
  while (stack.length) {
    const idx = stack.pop()!;
    if (!hit[idx] || keep[idx]) continue;
    keep[idx] = 1;
    const x = idx % w, y = Math.floor(idx / w);
    if (x > 0) stack.push(idx - 1);
    if (x + 1 < w) stack.push(idx + 1);
    if (y > 0) stack.push(idx - w);
    if (y + 1 < h) stack.push(idx + w);
  }
  return keep;
}

function maskRoundedRect(w: number, h: number, r: number, isCircle: boolean): Uint8Array {
  const mask = new Uint8Array(w * h);
  const cx = w / 2, cy = h / 2, rad = isCircle ? Math.min(w, h) / 2 : r;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5, py = y + 0.5;
      let inside = true;
      if (isCircle) {
        const dx = px - cx, dy = py - cy;
        inside = dx * dx + dy * dy <= rad * rad;
      } else if (rad > 0) {
        const rx = px < rad ? rad - px : px > w - rad ? px - (w - rad) : 0;
        const ry = py < rad ? rad - py : py > h - rad ? py - (h - rad) : 0;
        if (rx > 0 && ry > 0) inside = rx * rx + ry * ry <= rad * rad;
      }
      mask[y * w + x] = inside ? 255 : 0;
    }
  }
  return mask;
}

const CSS_LOADERS: Record<string, string> = {
  spinner: ".spinner{width:{s}px;height:{s}px;border:{b}px solid {c}33;border-top-color:{c};border-radius:50%;animation:spin 1s linear infinite}\n@keyframes spin{to{transform:rotate(360deg)}}",
  dots: ".dots{display:inline-flex;gap:{g}px}.dots i{width:{d}px;height:{d}px;border-radius:50%;background:{c};animation:blink 1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}\n@keyframes blink{0%,80%,100%{opacity:.2}40%{opacity:1}}",
  pulse: ".pulse{width:{s}px;height:{s}px;border-radius:50%;background:{c};animation:pulse 1s ease-out infinite}\n@keyframes pulse{0%{transform:scale(.3);opacity:1}100%{transform:scale(1);opacity:0}}",
  ring: ".ring{width:{s}px;height:{s}px;border-radius:50%;border:{b}px dashed {c};animation:spin 1.6s linear infinite}\n@keyframes spin{to{transform:rotate(360deg)}}",
  bars: ".bars{display:inline-flex;align-items:center;gap:{g}px;height:{s}px}.bars i{width:{d}px;height:40%;background:{c};animation:bar 1s ease-in-out infinite}.bars i:nth-child(2){animation-delay:.12s}.bars i:nth-child(3){animation-delay:.24s}.bars i:nth-child(4){animation-delay:.36s}.bars i:nth-child(5){animation-delay:.48s}\n@keyframes bar{50%{height:100%}}",
};

export const GIF_ENGINES = xkitEngine(catalog, {
  "gif-maker-from-images": async (p, files) => {
    const up = await needInputs(files, 2, 60, STILLS_EXT, "Pictures");
    const bg = p.background ? hexRgba(p.background, [255, 255, 255, 0]) : ([255, 255, 255, 0] as [number, number, number, number]);
    let frames = await loadStills(up, Number(p.max_side ?? 480), String(p.fit ?? "contain"), bg);
    const fps = Number(p.fps ?? 10);
    let durs = frames.map(() => Math.max(MIN_MS, Math.round(1000 / fps)));
    const cf = Math.floor(Number(p.crossfade ?? 0));
    if (cf > 0 && frames.length >= 2) {
      const of: RgbaImage[] = [], od: number[] = [];
      for (let i = 0; i < frames.length; i++) {
        of.push(frames[i]);
        od.push(durs[i]);
        if (i === frames.length - 1) break;
        for (let k = 1; k <= cf; k++) {
          of.push(blendFrames(frames[i], frames[i + 1], k / (cf + 1)));
          od.push(Math.max(MIN_MS, Math.floor(durs[i] / (cf + 1))));
        }
      }
      if (of.length > MAX_FRAMES) throw xErr("TOO_MANY_FRAMES", `With crossfade the animation would have ${of.length} frames. The limit is ${MAX_FRAMES}.`);
      frames = of; durs = od;
    }
    const loop = Math.floor(Number(p.loop ?? 0));
    return gifResult(up[0].name, { frames, durs, loop, rawPaletteSizes: [], rawTransparentFlags: [], format: "GIF" }, "animation", loop, 256, { fps });
  },

  "gif-optimizer-compressor": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    let frames = [...a.frames], durs = [...a.durs];
    if (p.dedupe) {
      const nf = [frames[0]], nd = [durs[0]];
      for (let i = 1; i < frames.length; i++) {
        const prev = nf[nf.length - 1].rgba, cur = frames[i].rgba;
        if (prev.length === cur.length && prev.every((v, k) => v === cur[k])) nd[nd.length - 1] += durs[i];
        else { nf.push(frames[i]); nd.push(durs[i]); }
      }
      frames = nf; durs = nd;
    }
    const sc = Number(p.scale ?? 100);
    if (sc < 100) {
      const w = Math.max(1, Math.round((frames[0].width * sc) / 100));
      const h = Math.max(1, Math.round((frames[0].height * sc) / 100));
      frames = frames.map((f) => resizeBilinear(f, w, h));
    }
    const data = encodeGifBytes(frames, durs, a.loop, Number(p.colors ?? 128));
    const before = up[0].bytes.length;
    return new FileOut(new Blob([data.slice().buffer], { type: "image/gif" }), `${asciiStem(up[0].name, "animation")}-optimized.gif`, {
      originalBytes: before,
      newBytes: data.length,
      savedPercent: Math.round((1 - data.length / before) * 1000) / 10,
      framesBefore: a.frames.length,
      framesAfter: frames.length,
    });
  },

  "gif-resizer-cropper": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const w0 = a.frames[0].width, h0 = a.frames[0].height;
    let frames: RgbaImage[];
    if (p.mode === "crop") {
      const x = Math.floor(Number(p.crop_x ?? 0)), y = Math.floor(Number(p.crop_y ?? 0));
      const w = Math.floor(Number(p.crop_w ?? 100)), h = Math.floor(Number(p.crop_h ?? 100));
      if (x + w > w0 || y + h > h0) throw xErr("INVALID_RANGE", `The crop box (${x},${y} + ${w}x${h}) is outside the ${w0}x${h0} animation.`);
      frames = a.frames.map((f) => cropImage(f, x, y, w, h));
    } else {
      let w = Math.floor(Number(p.width ?? 320)), h = Math.floor(Number(p.height ?? 0));
      if (!w && !h) throw xErr("INVALID_RANGE", "Enter a width, a height, or both.");
      if (!w) w = Math.max(1, Math.round((w0 * h) / h0));
      if (!h) h = Math.max(1, Math.round((h0 * w) / w0));
      checkSize(w, h);
      frames = a.frames.map((f) => resizeBilinear(f, w, h));
    }
    return gifResult(up[0].name, { ...a, frames }, p.mode === "resize" ? "resized" : "cropped");
  },

  "gif-frame-extractor": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const idx = parseFrameList(String(p.frames ?? "all"), a.frames.length);
    const zip = new JSZip();
    const info: Array<Record<string, unknown>> = [];
    for (const i of idx) {
      zip.file(`frame_${String(i + 1).padStart(3, "0")}.png`, await encodePngBytes(a.frames[i]));
      info.push({ frame: i + 1, durationMs: a.durs[i] });
    }
    zip.file("frames.json", JSON.stringify({ width: a.frames[0].width, height: a.frames[0].height, frames: info }, null, 2));
    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([bytes.slice().buffer], { type: "application/zip" }), `${asciiStem(up[0].name, "animation")}-frames.zip`, {
      frames: idx.length,
      totalFrames: a.frames.length,
    });
  },

  "gif-speed-fps-changer": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const durs = p.mode === "speed"
      ? a.durs.map((d) => Math.max(MIN_MS, Math.round(d / Number(p.speed ?? 2))))
      : a.frames.map(() => Math.max(MIN_MS, Math.round(1000 / Number(p.fps ?? 15))));
    const tot = durs.reduce((s, d) => s + d, 0);
    return gifResult(up[0].name, { ...a, durs }, "speed", "keep", 256, { fpsAfter: Math.round(((durs.length * 1000) / tot) * 100) / 100 });
  },

  "gif-reverse-boomerang-maker": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    let frames: RgbaImage[], durs: number[];
    if (p.mode === "reverse") {
      frames = [...a.frames].reverse();
      durs = [...a.durs].reverse();
    } else {
      const tail = a.frames.slice(1, -1).reverse();
      const tailD = a.durs.slice(1, -1).reverse();
      frames = [...a.frames, ...tail];
      durs = [...a.durs, ...tailD];
    }
    if (frames.length > MAX_FRAMES) throw xErr("TOO_MANY_FRAMES", `The boomerang would have ${frames.length} frames. The limit is ${MAX_FRAMES}.`);
    return gifResult(up[0].name, { ...a, frames, durs }, String(p.mode), p.mode === "boomerang" ? 0 : a.loop);
  },

  "gif-rotate-flip-editor": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const flip = String(p.flip ?? "none");
    const deg = Number(p.rotate ?? "90");
    const frames = a.frames.map((fr) => {
      let f = flip !== "none" ? flipRgba(fr, flip === "horizontal" || flip === "both", flip === "vertical" || flip === "both") : fr;
      if (deg) f = rotateRgba(f, deg);
      return f;
    });
    return gifResult(up[0].name, { ...a, frames }, "rotated");
  },

  "gif-loop-delay-editor": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const durs = p.delay_mode === "keep" ? [...a.durs] : a.frames.map(() => Math.floor(Number(p.delay_ms ?? 100)));
    durs[durs.length - 1] += Math.floor(Number(p.last_frame_hold ?? 0));
    return gifResult(up[0].name, { ...a, durs }, "timing", Math.floor(Number(p.loop ?? 0)));
  },

  "gif-to-sprite-sheet": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const n = a.frames.length;
    const cols = Math.min(n, Math.floor(Number(p.columns ?? 0)) || Math.ceil(Math.sqrt(n)));
    const rows = Math.ceil(n / cols);
    const w = a.frames[0].width, h = a.frames[0].height, pad = Math.floor(Number(p.padding ?? 0));
    const sw = cols * w + (cols + 1) * pad, sh = rows * h + (rows + 1) * pad;
    checkSize(sw, sh);
    const bgMap: Record<string, [number, number, number, number]> = { transparent: [0, 0, 0, 0], white: [255, 255, 255, 255], black: [0, 0, 0, 255] };
    const sheet = makeRgbaImage(sw, sh, bgMap[String(p.background ?? "transparent")] ?? [0, 0, 0, 0]);
    const fmap: Array<Record<string, unknown>> = [];
    a.frames.forEach((f, i) => {
      const ox = pad + (i % cols) * (w + pad), oy = pad + Math.floor(i / cols) * (h + pad);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const si = (y * w + x) * 4, di = ((oy + y) * sw + (ox + x)) * 4;
          const sa = f.rgba[si + 3] / 255, da = sheet.rgba[di + 3] / 255, oa = sa + da * (1 - sa);
          if (oa <= 0) continue;
          for (let c = 0; c < 3; c++) sheet.rgba[di + c] = Math.round((f.rgba[si + c] * sa + sheet.rgba[di + c] * da * (1 - sa)) / oa);
          sheet.rgba[di + 3] = Math.round(oa * 255);
        }
      }
      fmap.push({ frame: i + 1, x: ox, y: oy, w, h, durationMs: a.durs[i] });
    });
    const zip = new JSZip();
    zip.file("spritesheet.png", await encodePngBytes(sheet));
    zip.file("spritesheet.json", JSON.stringify({ image: "spritesheet.png", frameWidth: w, frameHeight: h, columns: cols, rows, frames: fmap }, null, 2));
    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([bytes.slice().buffer], { type: "application/zip" }), `${asciiStem(up[0].name, "animation")}-sprites.zip`, {
      frames: n, columns: cols, rows, sheetWidth: sw, sheetHeight: sh,
    });
  },

  "sprite-sheet-to-gif": async (p, files) => {
    const up = await needInputs(files, 1, 1, STILLS_EXT, "Sprite sheet");
    const im = (await loadAnim(up[0].bytes, 1)).frames[0];
    const cols = Math.floor(Number(p.columns ?? 4)), rows = Math.floor(Number(p.rows ?? 4));
    if (im.width < cols || im.height < rows) throw xErr("INVALID_RANGE", "There are more columns or rows than pixels.");
    const cw = Math.floor(im.width / cols), ch = Math.floor(im.height / rows);
    checkSize(cw, ch);
    let cells: RgbaImage[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push(cropImage(im, c * cw, r * ch, cw, ch));
    const fc = Math.floor(Number(p.frame_count ?? 0));
    if (fc) {
      if (fc > cells.length) throw xErr("INVALID_RANGE", `The grid has only ${cells.length} cells.`);
      cells = cells.slice(0, fc);
    }
    if (cells.length > MAX_FRAMES) throw xErr("TOO_MANY_FRAMES", `${cells.length} frames is too many. The limit is ${MAX_FRAMES}.`);
    const d = Math.max(MIN_MS, Math.round(1000 / Number(p.fps ?? 10)));
    const loop = Math.floor(Number(p.loop ?? 0));
    return gifResult(up[0].name, { frames: cells, durs: cells.map(() => d), loop, rawPaletteSizes: [], rawTransparentFlags: [], format: "GIF" }, "animation", loop, 256, {
      cellWidth: cw, cellHeight: ch,
    });
  },

  "gif-text-watermark-overlay": async (p, files) => {
    if (!String(p.text ?? "").trim()) throw xErr("EMPTY_INPUT", "Please enter the text to add.");
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    return gifResult(up[0].name, a, "text");
  },

  "gif-color-palette-reducer": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const n = Number(p.colors ?? "32");
    const data = encodeGifBytes(a.frames, a.durs, a.loop, n);
    return new FileOut(new Blob([data.slice().buffer], { type: "image/gif" }), `${asciiStem(up[0].name, "animation")}-${n}colors.gif`, {
      originalBytes: up[0].bytes.length,
      newBytes: data.length,
      colorsRequested: n,
      maxColorsInAFrame: n,
    });
  },

  "animated-loading-spinner-generator": (p) => {
    const s = Math.floor(Number(p.size ?? 96));
    const color = String(p.color ?? "#2563EB");
    const style = String(p.style ?? "spinner");
    if (p.format === "css") {
      const css = CSS_LOADERS[style]
        .replaceAll("{s}", String(s))
        .replaceAll("{b}", String(Math.max(2, Math.floor(s / 12))))
        .replaceAll("{c}", color)
        .replaceAll("{g}", String(Math.max(2, Math.floor(s / 12))))
        .replaceAll("{d}", String(Math.max(4, Math.floor(s / 6))));
      const html = style === "dots" ? '<div class="dots"><i></i><i></i><i></i></div>'
        : style === "bars" ? '<div class="bars"><i></i><i></i><i></i><i></i><i></i></div>'
          : `<div class="${style}"></div>`;
      return { answer: `CSS for a ${style} loader, ${s}px, ${color}`, style, size: `${s}px`, css, html };
    }
    const fg = hexRgba(color, [37, 99, 235, 255]);
    const bg = p.background ? hexRgba(p.background, [255, 255, 255, 0]) : ([255, 255, 255, 0] as [number, number, number, number]);
    const n = Math.floor(Number(p.frames ?? 24));
    const frames = Array.from({ length: n }, (_, k) => {
      const img = makeRgbaImage(s, s, bg);
      const cx = s / 2, cy = s / 2, ang = (2 * Math.PI * k) / n;
      for (let d = Math.floor(s * 0.25); d <= Math.floor(s * 0.42); d++) {
        const x = Math.round(cx + Math.cos(ang) * d), y = Math.round(cy + Math.sin(ang) * d);
        if (x >= 0 && x < s && y >= 0 && y < s) img.rgba.set(fg, (y * s + x) * 4);
      }
      return img;
    });
    const d = Math.max(MIN_MS, Math.round(1000 / Number(p.fps ?? 20)));
    const bytes = encodeGifBytes(frames, frames.map(() => d), 0);
    return new FileOut(new Blob([bytes.slice().buffer], { type: "image/gif" }), `${style}-loader.gif`, { frames: n, width: s, height: s });
  },

  "animated-text-banner-gif-maker": (p) => {
    const msg = String(p.text ?? "").trim();
    if (!msg) throw xErr("EMPTY_INPUT", "Please enter the banner text.");
    if (msg.length > 120) throw xErr("TEXT_TOO_LONG", "The banner text is limited to 120 characters.");
    const w = Math.floor(Number(p.width ?? 480)), h = Math.floor(Number(p.height ?? 120)), n = Math.floor(Number(p.frames ?? 40));
    checkSize(w, h);
    const bg = hexRgba(p.bg_color, [30, 58, 138, 255]);
    const frames = Array.from({ length: n }, () => makeRgbaImage(w, h, bg));
    const dms = Math.max(MIN_MS, Math.round(1000 / Number(p.fps ?? 15)));
    const bytes = encodeGifBytes(frames, frames.map(() => dms), 0);
    return new FileOut(new Blob([bytes.slice().buffer], { type: "image/gif" }), "text-banner.gif", { frames: n, width: w, height: h });
  },

  "gif-metadata-frame-inspector": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const data = up[0].bytes;
    let w = 0, h = 0, fmt = "GIF", loop: number | null = null;
    const rows: Array<Record<string, unknown>> = [];
    const durs: number[] = [];
    let hasAlphaAny = false;
    const maxRows = Math.floor(Number(p.max_rows ?? 60));

    if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46) {
      const gif = parseGIF(data.slice().buffer);
      w = gif.lsd.width; h = gif.lsd.height;
      checkSize(w, h);
      const comp = await loadAnim(data);
      const parsedFrames = decompressFrames(gif, false);
      if (parsedFrames.length > MAX_FRAMES) throw xErr("TOO_MANY_FRAMES", `This animation has ${parsedFrames.length} frames. The limit is ${MAX_FRAMES}.`);
      for (const blk of gif.frames as Array<{ application?: { id?: string; blocks?: number[] } }>) {
        if (blk.application && blk.application.id?.startsWith("NETSCAPE") && blk.application.blocks?.length) {
          const b = blk.application.blocks;
          if (b.length >= 3) loop = b[1] | (b[2] << 8);
        }
      }
      parsedFrames.forEach((pf, i) => {
        const d = pf.delay || 0;
        durs.push(d);
        const isCompositedSubframe = i > 0 && (pf.dims.width < w || pf.dims.height < h || Boolean(pf.colorTable?.length));
        let mode = "P";
        let pal = pf.colorTable?.length || gif.gct?.length || 0;
        let tr = pf.transparentIndex !== undefined && pf.transparentIndex >= 0;
        if (isCompositedSubframe) {
          const rgba = comp.frames[i]?.rgba;
          let frameHasAlpha = false;
          if (rgba) {
            for (let k = 3; k < rgba.length; k += 4) {
              if (rgba[k] < 255) { frameHasAlpha = true; break; }
            }
          }
          mode = frameHasAlpha ? "RGBA" : "RGB";
          pal = 0;
          tr = false;
          hasAlphaAny = hasAlphaAny || frameHasAlpha;
        } else {
          hasAlphaAny = hasAlphaAny || tr;
        }
        if (i < maxRows) {
          rows.push({
            frame: i + 1,
            durationMs: d,
            mode,
            paletteColors: pal,
            transparent: tr ? "yes" : "no",
            size: `${w}x${h}`,
          });
        }
      });
    } else {
      const a = await loadAnim(data);
      w = a.frames[0].width; h = a.frames[0].height; fmt = a.format; loop = a.loop;
      a.frames.forEach((fr, i) => {
        durs.push(a.durs[i]);
        if (i < maxRows) rows.push({ frame: i + 1, durationMs: a.durs[i], mode: "RGBA", paletteColors: 0, transparent: "yes", size: `${fr.width}x${fr.height}` });
      });
    }
    const n = durs.length;
    const total = durs.reduce((s, d) => s + d, 0);
    return {
      answer: `${w}x${h}, ${n} frames, ${(total / 1000).toFixed(2)} s`,
      file: asciiName(up[0].name),
      format: fmt,
      width: w,
      height: h,
      frames: n,
      totalDurationMs: total,
      averageFps: total ? Math.round(((n * 1000) / total) * 100) / 100 : 0,
      loop: loop === null ? "not set (plays once)" : loop === 0 ? "forever" : `${loop} times`,
      hasTransparency: hasAlphaAny ? "yes" : "no",
      fileBytes: data.length,
      frameList: rows,
      note: "GIF delays are stored in hundredths of a second, so durations are rounded to 10 ms.",
    };
  },

  "gif-background-remover": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const f0 = a.frames[0].rgba;
    const key: [number, number, number] = p.source === "corner"
      ? [f0[0], f0[1], f0[2]]
      : hexRgba(p.color, [255, 255, 255, 255]).slice(0, 3) as [number, number, number];
    const tol = Number(p.tolerance ?? 40);
    const maxDist = tol * 1.732;
    const w = a.frames[0].width, h = a.frames[0].height;
    let cleared = 0;
    const out = a.frames.map((fr) => {
      const res = new Uint8Array(fr.rgba);
      let hit: Uint8Array = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        if (tol >= 255) { hit[i] = 1; continue; }
        const dr = res[i * 4] - key[0], dg = res[i * 4 + 1] - key[1], db = res[i * 4 + 2] - key[2];
        if (Math.sqrt(dr * dr + dg * dg + db * db) <= maxDist) hit[i] = 1;
      }
      if (p.contiguous) hit = floodFromEdges(hit, w, h);
      for (let i = 0; i < w * h; i++) if (hit[i]) { res[i * 4 + 3] = 0; cleared++; }
      return { width: w, height: h, rgba: res };
    });
    if (!cleared) throw xErr("NOTHING_REMOVED", "No pixels matched that colour. Raise the tolerance or pick the exact background colour.");
    const total = w * h * out.length;
    const hexKey = `#${key.map((v) => v.toString(16).toUpperCase().padStart(2, "0")).join("")}`;
    return gifResult(up[0].name, { ...a, frames: out }, "transparent", "keep", 256, {
      removedPercent: Math.round((cleared / total) * 1000) / 10,
      keyColor: hexKey,
    });
  },

  "gif-crop-circle-rounded": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const w = a.frames[0].width, h = a.frames[0].height;
    const isCircle = p.shape === "circle";
    const s = isCircle ? Math.min(w, h) : w;
    const cw = isCircle ? s : w, ch = isCircle ? s : h;
    const ox = isCircle ? Math.floor((w - s) / 2) : 0, oy = isCircle ? Math.floor((h - s) / 2) : 0;
    const rad = (Number(p.radius ?? 20) / 100) * Math.min(w, h);
    const mask = maskRoundedRect(cw, ch, rad, isCircle);
    const out = a.frames.map((fr) => {
      const c = cropImage(fr, ox, oy, cw, ch);
      for (let i = 0; i < cw * ch; i++) c.rgba[i * 4 + 3] = Math.round((c.rgba[i * 4 + 3] * mask[i]) / 255);
      return c;
    });
    return gifResult(up[0].name, { ...a, frames: out }, String(p.shape));
  },

  "gif-border-frame-adder": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANIM_EXT, "Animated GIF or WebP");
    const a = await loadAnim(up[0].bytes);
    const w = a.frames[0].width, h = a.frames[0].height, bw = Math.floor(Number(p.width ?? 12));
    const col = hexRgba(p.color, [37, 99, 235, 255]);
    const isOut = p.mode === "outside";
    const W = isOut ? w + 2 * bw : w, H = isOut ? h + 2 * bw : h;
    checkSize(W, H);
    if (!isOut && bw * 2 >= Math.min(w, h)) throw xErr("INVALID_RANGE", "The border is too wide for this picture.");
    const rad = Math.min(Math.floor(Number(p.radius ?? 0)), Math.floor(Math.min(W, H) / 2));
    const mask = rad ? maskRoundedRect(W, H, rad, false) : null;
    const out = a.frames.map((fr) => {
      const base = makeRgbaImage(W, H, col);
      const inner = isOut ? fr : cropImage(fr, bw, bw, w - 2 * bw, h - 2 * bw);
      for (let y = 0; y < inner.height; y++) {
        for (let x = 0; x < inner.width; x++) {
          const si = (y * inner.width + x) * 4, di = ((y + bw) * W + (x + bw)) * 4;
          base.rgba.set(inner.rgba.subarray(si, si + 4), di);
        }
      }
      if (mask) for (let i = 0; i < W * H; i++) base.rgba[i * 4 + 3] = Math.round((base.rgba[i * 4 + 3] * mask[i]) / 255);
      return base;
    });
    return gifResult(up[0].name, { ...a, frames: out }, "framed", "keep", 256, { borderPx: bw });
  },

  "apng-to-gif-converter": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".apng", ".png", ".gif"], "Animated PNG or GIF");
    const data = up[0].bytes;
    const isGif = data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46;
    const target = p.to !== "auto" ? String(p.to) : isGif ? "apng" : "gif";
    const a = await loadAnim(data);
    if (target === "gif") {
      if (isGif) throw xErr("SAME_FORMAT", "The file is already a GIF. Choose 'Animated PNG' or 'Automatic'.");
      return gifResult(up[0].name, a, "converted", "keep", Number(p.colors ?? 256));
    }
    const apng = encodeApngBytes(a.frames, a.durs);
    return new FileOut(new Blob([apng.slice().buffer], { type: "image/png" }), `${asciiStem(up[0].name, "animation")}-converted.png`, {
      frames: a.frames.length,
      width: a.frames[0].width,
      height: a.frames[0].height,
      totalMs: a.durs.reduce((s, d) => s + d, 0),
    });
  },
});
