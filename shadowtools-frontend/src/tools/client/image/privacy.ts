/* 5 Watermark, Text Overlay, Region Blur & Metadata tools (port of image_privacy.py). */
import { cropImage, compositeOver, tryCanvas2d, type RgbaImage } from "../shared/img-canvas";
import { asciiName } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { exifOrientation, exifReport } from "../shared/exif";
import { pyDumps } from "../shared/py";
import { RASTER_EXT, decodeImageEx, encodeImageEx, flipRgba, gaussianBlurRgba, hexRgba, rotateArbitrary, runImageBatch, runImageTextBatch, stemName, type ImgHandler } from "./common";

interface TextLayerOpts {
  opacity?: number;
  outline?: boolean;
  outlineColor?: [number, number, number, number];
  align?: "left" | "center" | "right";
  angle?: number;
  maxWidth?: number;
}

function rotateRgbaLayer(src: RgbaImage, angleDeg: number): RgbaImage {
  if (!angleDeg) return src;
  const rad = (-angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const nw = Math.max(1, Math.ceil(Math.abs(src.width * cos) + Math.abs(src.height * sin)));
  const nh = Math.max(1, Math.ceil(Math.abs(src.width * sin) + Math.abs(src.height * cos)));
  const out = new Uint8Array(nw * nh * 4);
  const cx = (src.width - 1) / 2;
  const cy = (src.height - 1) / 2;
  const ncx = (nw - 1) / 2;
  const ncy = (nh - 1) / 2;
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const dx = x - ncx;
      const dy = y - ncy;
      const sx = Math.round(dx * cos + dy * sin + cx);
      const sy = Math.round(-dx * sin + dy * cos + cy);
      if (sx >= 0 && sx < src.width && sy >= 0 && sy < src.height) {
        const si = (sy * src.width + sx) * 4;
        const di = (y * nw + x) * 4;
        out[di] = src.rgba[si];
        out[di + 1] = src.rgba[si + 1];
        out[di + 2] = src.rgba[si + 2];
        out[di + 3] = src.rgba[si + 3];
      }
    }
  }
  return { width: nw, height: nh, rgba: out };
}

function wrapLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    if (!maxChars || para.length <= maxChars) {
      out.push(para);
      continue;
    }
    let cur = "";
    for (const word of para.split(" ")) {
      const trial = cur ? `${cur} ${word}` : word;
      if (trial.length <= maxChars || !cur) cur = trial;
      else {
        out.push(cur);
        cur = word;
      }
    }
    if (cur) out.push(cur);
  }
  return out.length ? out : [""];
}

function renderTextLayer(
  text: string,
  pxSize: number,
  color: [number, number, number, number],
  opts: TextLayerOpts = {},
): RgbaImage {
  const opacity = Math.max(0, Math.min(1, opts.opacity ?? 1));
  const outline = Boolean(opts.outline);
  const outlineColor = opts.outlineColor ?? [0, 0, 0, 255];
  const align = opts.align ?? "left";
  const angle = opts.angle ?? 0;
  const maxWidth = opts.maxWidth ?? 0;
  const approxCharW = Math.max(4, pxSize * 0.58);
  const maxChars = maxWidth > 0 ? Math.max(4, Math.floor(maxWidth / approxCharW)) : 0;
  const lines = wrapLines(text, maxChars);
  const lineH = Math.max(8, Math.round(pxSize * 1.25));
  const pad = outline ? Math.max(4, Math.round(pxSize / 6)) : 4;

  const probe = tryCanvas2d(1, 1);
  if (probe) {
    probe.ctx.font = `bold ${pxSize}px sans-serif`;
    // Re-wrap using exact canvas measurement when maxWidth is set
    const measuredLines = maxWidth > 0
      ? text.split(/\r?\n/).flatMap((para) => {
          const words = para.split(" ");
          const acc: string[] = [];
          let cur = "";
          for (const w of words) {
            const trial = cur ? `${cur} ${w}` : w;
            if (probe.ctx.measureText(trial).width <= maxWidth || !cur) cur = trial;
            else {
              acc.push(cur);
              cur = w;
            }
          }
          acc.push(cur);
          return acc;
        })
      : lines;
    const textW = Math.max(8, Math.ceil(Math.max(...measuredLines.map((l) => probe.ctx.measureText(l).width))));
    const lw = textW + pad * 2;
    const lh = measuredLines.length * lineH + pad * 2;
    const drawInfo = tryCanvas2d(lw, lh);
    if (drawInfo) {
      const ctx = drawInfo.ctx;
      ctx.globalAlpha = opacity;
      ctx.font = `bold ${pxSize}px sans-serif`;
      ctx.textBaseline = "top";
      ctx.textAlign = align;
      const ax = align === "center" ? lw / 2 : align === "right" ? lw - pad : pad;
      for (let i = 0; i < measuredLines.length; i++) {
        const yy = pad + i * lineH;
        if (outline) {
          ctx.strokeStyle = `rgba(${outlineColor[0]},${outlineColor[1]},${outlineColor[2]},${outlineColor[3] / 255})`;
          ctx.lineWidth = Math.max(2, Math.round(pxSize / 12));
          ctx.lineJoin = "round";
          ctx.strokeText(measuredLines[i], ax, yy);
        }
        ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${color[3] / 255})`;
        ctx.fillText(measuredLines[i], ax, yy);
      }
      const raw: RgbaImage = {
        width: lw,
        height: lh,
        rgba: new Uint8Array(ctx.getImageData(0, 0, lw, lh).data),
      };
      return rotateRgbaLayer(raw, angle);
    }
  }

  // Headless bitmap stamp fallback (used in Node/Vitest without Canvas2D)
  const lw = Math.max(8, Math.ceil(Math.max(...lines.map((l) => l.length)) * approxCharW) + pad * 2);
  const lh = Math.max(8, lines.length * lineH + pad * 2);
  const rgba = new Uint8Array(lw * lh * 4);
  const fillA = Math.round(color[3] * opacity);
  const borderA = Math.round(outlineColor[3] * opacity);
  lines.forEach((line, idx) => {
    const bw = Math.max(4, Math.round(line.length * approxCharW));
    const bx = align === "center" ? Math.floor((lw - bw) / 2) : align === "right" ? lw - pad - bw : pad;
    const by = pad + idx * lineH;
    const bh = Math.max(4, pxSize);
    const y0 = Math.max(0, by - (outline ? 1 : 0));
    const y1 = Math.min(lh, by + bh + (outline ? 1 : 0));
    const x0 = Math.max(0, bx - (outline ? 1 : 0));
    const x1 = Math.min(lw, bx + bw + (outline ? 1 : 0));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const isEdge = outline && (x < bx || x >= bx + bw || y < by || y >= by + bh);
        const c = isEdge ? outlineColor : color;
        const a = isEdge ? borderA : fillA;
        const i = (y * lw + x) * 4;
        rgba[i] = c[0];
        rgba[i + 1] = c[1];
        rgba[i + 2] = c[2];
        rgba[i + 3] = a;
      }
    }
  });
  return rotateRgbaLayer({ width: lw, height: lh, rgba }, angle);
}

function placeBox(baseW: number, baseH: number, boxW: number, boxH: number, position: string, margin: number): [number, number] {
  const xs: Record<string, number> = { left: margin, center: Math.floor((baseW - boxW) / 2), right: baseW - boxW - margin };
  const ys: Record<string, number> = { top: margin, middle: Math.floor((baseH - boxH) / 2), bottom: baseH - boxH - margin };
  const dash = position.indexOf("-");
  let vert = "middle";
  let horiz = "center";
  if (dash >= 0) {
    vert = position.slice(0, dash);
    horiz = position.slice(dash + 1);
  } else if (position === "top" || position === "bottom") {
    vert = position;
    horiz = "center";
  } else if (position === "left" || position === "right") {
    vert = "middle";
    horiz = position;
  }
  return [
    Math.max(0, xs[horiz] ?? xs.center),
    Math.max(0, ys[vert] ?? ys.middle),
  ];
}

function applyExifOrientation(im: RgbaImage, orient: number): RgbaImage {
  if (orient === 2) return flipRgba(im, true);
  if (orient === 3) return rotateArbitrary(im, 180, [0, 0, 0, 0], true);
  if (orient === 4) return flipRgba(im, false);
  if (orient === 5) return flipRgba(rotateArbitrary(im, 90, [0, 0, 0, 0], true), true);
  if (orient === 6) return rotateArbitrary(im, 90, [0, 0, 0, 0], true);
  if (orient === 7) return flipRgba(rotateArbitrary(im, 270, [0, 0, 0, 0], true), true);
  if (orient === 8) return rotateArbitrary(im, 270, [0, 0, 0, 0], true);
  return im;
}

function asciiAt(bytes: Uint8Array, start: number, maxLen: number): string {
  const end = Math.min(bytes.length, start + maxLen);
  let out = "";
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function detectContainerMetadata(
  bytes: Uint8Array,
  fmt: string,
): { hasXmp: boolean; hasIcc: boolean; hasIptc: boolean; hasComments: boolean } {
  let hasXmp = false;
  let hasIcc = false;
  let hasIptc = false;
  let hasComments = false;
  const upper = fmt.toUpperCase();

  if (upper === "JPEG" && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let pos = 2;
    while (pos + 1 < bytes.length) {
      if (bytes[pos] !== 0xff) break;
      while (pos + 1 < bytes.length && bytes[pos + 1] === 0xff) pos++;
      if (pos + 1 >= bytes.length) break;
      const m = bytes[pos + 1];
      if (m === 0xda || m === 0xd9) break;
      if (m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xd8)) {
        pos += 2;
        continue;
      }
      if (pos + 4 > bytes.length) break;
      const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (segLen < 2 || pos + 2 + segLen > bytes.length) break;
      const head = asciiAt(bytes, pos + 4, Math.min(32, segLen - 2));
      if (m === 0xe1 && head.startsWith("http://ns.adobe.com/xap/")) hasXmp = true;
      else if (m === 0xe2 && head.startsWith("ICC_PROFILE")) hasIcc = true;
      else if (m === 0xed && head.startsWith("Photoshop 3.0")) hasIptc = true;
      else if (m === 0xfe) hasComments = true;
      pos += 2 + segLen;
    }
  } else if (upper === "PNG" && bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    let pos = 8;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    while (pos + 12 <= bytes.length) {
      const len = dv.getUint32(pos, false);
      const type = asciiAt(bytes, pos + 4, 4);
      if (pos + 12 + len > bytes.length) break;
      if (type === "iCCP") hasIcc = true;
      else if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
        if (asciiAt(bytes, pos + 8, Math.min(24, len)).startsWith("XML:com.adobe.xmp")) hasXmp = true;
        else hasComments = true;
      }
      if (type === "IEND") break;
      pos += 12 + len;
    }
  } else if (upper === "WEBP" && bytes.length >= 12 && asciiAt(bytes, 0, 4) === "RIFF" && asciiAt(bytes, 8, 4) === "WEBP") {
    let pos = 12;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    while (pos + 8 <= bytes.length) {
      const id = asciiAt(bytes, pos, 4);
      const size = dv.getUint32(pos + 4, true);
      if (id === "XMP ") hasXmp = true;
      else if (id === "ICCP") hasIcc = true;
      const step = 8 + size + (size & 1);
      if (step <= 8 || pos + step > bytes.length) break;
      pos += step;
    }
  }
  return { hasXmp, hasIcc, hasIptc, hasComments };
}

function stripJpegMetadataSegments(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];
  let total = 2;
  let pos = 2;
  let reachedSos = false;
  while (pos + 1 < bytes.length) {
    if (bytes[pos] !== 0xff) return null;
    while (pos + 1 < bytes.length && bytes[pos + 1] === 0xff) pos++;
    if (pos + 1 >= bytes.length) return null;
    const marker = bytes[pos + 1];
    if (marker === 0xda) {
      const tail = bytes.subarray(pos);
      parts.push(tail);
      total += tail.length;
      reachedSos = true;
      break;
    }
    if (marker === 0xd9) {
      parts.push(new Uint8Array([0xff, 0xd9]));
      total += 2;
      break;
    }
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      parts.push(bytes.subarray(pos, pos + 2));
      total += 2;
      pos += 2;
      continue;
    }
    if (pos + 4 > bytes.length) return null;
    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (segLen < 2 || pos + 2 + segLen > bytes.length) return null;
    const isMeta = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMeta) {
      const seg = bytes.subarray(pos, pos + 2 + segLen);
      parts.push(seg);
      total += seg.length;
    }
    pos += 2 + segLen;
  }
  if (!reachedSos) return null;
  const out = new Uint8Array(total);
  let off = 0;
  for (const part of parts) {
    out.set(part, off);
    off += part.length;
  }
  return out;
}

export const PRIVACY_HANDLERS: Record<string, ImgHandler> = {
  "watermark-image": (p, files) => {
    const txt = String(p.text ?? "").trim();
    if (!txt) throw xErr("EMPTY_INPUT", "Please enter watermark text.");
    const pct = Math.max(1, Math.min(50, Number(p.size ?? 8)));
    const op = Math.max(0, Math.min(1, Number(p.opacity ?? 50) / 100));
    const angle = Math.max(-180, Math.min(180, Number(p.angle ?? 0)));
    const col = hexRgba(p.color, [255, 255, 255, 255]);
    const layout = String(p.layout ?? "single");
    const pos = String(p.position ?? "bottom-right");
    return runImageBatch(files, 20, RASTER_EXT, "image", "watermarked-images.zip", async (f) => {
      const dec = await decodeImageEx(f.bytes, f.name);
      const im = dec.frames[0];
      const out: RgbaImage = { width: im.width, height: im.height, rgba: new Uint8Array(im.rgba) };
      const sz = Math.max(8, Math.round(Math.min(im.width, im.height) * (pct / 100)));
      const layer = renderTextLayer(txt, sz, col, { opacity: op, angle });
      if (layout === "tile" || layout === "tiled") {
        const gap = Math.round(sz * 3);
        const stepX = Math.max(8, layer.width + gap);
        const stepY = Math.max(8, layer.height + gap);
        let row = 0;
        for (let yy = -layer.height; yy < im.height + stepY; yy += stepY, row++) {
          const shift = row % 2 ? Math.floor(stepX / 2) : 0;
          for (let xx = -layer.width; xx < im.width + stepX; xx += stepX) {
            compositeOver(out, layer, xx + shift, yy);
          }
        }
      } else {
        const margin = Math.round(Math.min(im.width, im.height) * 0.03);
        const [x, y] = placeBox(im.width, im.height, layer.width, layer.height, pos, margin);
        compositeOver(out, layer, x, y);
      }
      const enc = await encodeImageEx(out, dec.format.toLowerCase());
      return { name: `${stemName(f.name)}-watermarked.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
    });
  },

  "strip-image-metadata": (p, files) => {
    const reqFmt = String(p.format ?? "keep");
    const q = Number(p.quality ?? 95);
    return runImageBatch(files, 20, RASTER_EXT, "image", "clean-images.zip", async (f) => {
      const { exif, gps } = exifReport(f.bytes);
      const orient = exifOrientation(f.bytes);
      const dec = await decodeImageEx(f.bytes, f.name);
      const meta = detectContainerMetadata(f.bytes, dec.format);
      const keepOrig = reqFmt === "keep" || reqFmt === "same";
      const fmt = keepOrig ? (dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase()) : reqFmt;

      let outBytes: Uint8Array;
      let outExt: string;
      let outMime: string;
      const losslessJpg = keepOrig && dec.format === "JPEG" && orient <= 1 && q === 95 ? stripJpegMetadataSegments(f.bytes) : null;
      if (losslessJpg) {
        const check = exifReport(losslessJpg);
        if (check.exif.size === 0 && check.gps.size === 0) {
          outBytes = losslessJpg;
          outExt = "jpg";
          outMime = "image/jpeg";
        } else {
          const enc = await encodeImageEx(dec.frames[0], fmt, { quality: q });
          outBytes = enc.bytes;
          outExt = enc.ext;
          outMime = enc.mime;
        }
      } else {
        const upright = orient > 1 ? applyExifOrientation(dec.frames[0], orient) : dec.frames[0];
        const enc = await encodeImageEx(upright, fmt, { quality: q });
        outBytes = enc.bytes;
        outExt = enc.ext;
        outMime = enc.mime;
      }

      const removed: string[] = [];
      if (exif.size > 0) removed.push(`${exif.size} EXIF tag${exif.size === 1 ? "" : "s"}`);
      if (gps.size > 0) removed.push("GPS location");
      if (meta.hasXmp) removed.push("XMP");
      if (meta.hasIcc) removed.push("ICC profile");
      if (meta.hasIptc) removed.push("IPTC");
      if (meta.hasComments) removed.push("comments");
      if (orient > 1) removed.push("auto-oriented");
      const summary = removed.length > 0 ? `Removed ${removed.join(", ")}` : "No metadata found · saved clean";

      return {
        files: [{ name: `${stemName(f.name)}-clean.${outExt}`, bytes: outBytes, mime: outMime }],
        summary,
      };
    });
  },
};
