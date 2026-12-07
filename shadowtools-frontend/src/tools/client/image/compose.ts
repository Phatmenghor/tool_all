/* 7 Merge, Collage, Split Grid, Round Corners, DPI, Favicon & Palette tools (port of image_compose.py). */
import { quantize } from "gifenc";
import { strToU8, zipSync } from "fflate";
import { compositeOver, cropImage, makeRgbaImage, resizeBilinear, type RgbaImage } from "../shared/img-canvas";
import { FileOut, TextOut } from "../shared/report";
import { asciiName, needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { RASTER_EXT, checkDim, decodeImageEx, encodeIco, encodeImageEx, finishFiles, hexRgba, stemName, type ImgHandler } from "./common";

function roundCornersRgba(im: RgbaImage, radius: number, circle: boolean): RgbaImage {
  const out = new Uint8Array(im.rgba);
  const w = im.width, h = im.height;
  const r = circle ? Math.min(w, h) / 2 : Math.max(0, Math.min(Math.min(w, h) / 2, radius));
  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let inside = true;
      if (circle) {
        inside = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
      } else if (r > 0) {
        const dx = x < r ? r - (x + 0.5) : x >= w - r ? (x + 0.5) - (w - r) : 0;
        const dy = y < r ? r - (y + 0.5) : y >= h - r ? (y + 0.5) - (h - r) : 0;
        if (dx > 0 && dy > 0 && Math.hypot(dx, dy) > r) inside = false;
      }
      if (!inside) out[(y * w + x) * 4 + 3] = 0;
    }
  }
  return { width: w, height: h, rgba: out };
}

export const COMPOSE_HANDLERS: Record<string, ImgHandler> = {
  "merge-images": async (p, files) => {
    const up = await needInputs(files, 2, 20, RASTER_EXT, "images");
    const imgs = await Promise.all(up.map(async (f) => (await decodeImageEx(f.bytes, f.name)).frames[0]));
    const dir = String(p.direction ?? "vertical");
    const gap = Math.max(0, Math.round(Number(p.gap ?? 0)));
    const fit = String(p.fit ?? "match");
    const transp = Boolean(p.transparent);
    const bg: [number, number, number, number] = transp ? [0, 0, 0, 0] : hexRgba(p.background, [255, 255, 255, 255]);
    let normalized = imgs;
    if (fit === "match") {
      if (dir === "horizontal") {
        const th = Math.min(...imgs.map((i) => i.height));
        normalized = imgs.map((i) => (i.height === th ? i : resizeBilinear(i, Math.max(1, Math.round((i.width * th) / i.height)), th)));
      } else {
        const tw = Math.min(...imgs.map((i) => i.width));
        normalized = imgs.map((i) => (i.width === tw ? i : resizeBilinear(i, tw, Math.max(1, Math.round((i.height * tw) / i.width)))));
      }
    }
    const totalW = dir === "horizontal"
      ? normalized.reduce((s, i) => s + i.width, 0) + gap * (normalized.length - 1)
      : Math.max(...normalized.map((i) => i.width));
    const totalH = dir === "horizontal"
      ? Math.max(...normalized.map((i) => i.height))
      : normalized.reduce((s, i) => s + i.height, 0) + gap * (normalized.length - 1);
    checkDim(totalW, totalH);
    const canvas = makeRgbaImage(totalW, totalH, bg);
    let cursor = 0;
    for (const im of normalized) {
      const dx = dir === "horizontal" ? cursor : Math.floor((totalW - im.width) / 2);
      const dy = dir === "horizontal" ? Math.floor((totalH - im.height) / 2) : cursor;
      compositeOver(canvas, im, dx, dy);
      cursor += (dir === "horizontal" ? im.width : im.height) + gap;
    }
    const reqFmt = String(p.format ?? "png");
    const fmt = transp ? "png" : reqFmt;
    const enc = await encodeImageEx(canvas, fmt);
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: enc.mime }), `merged.${enc.ext}`, { width: totalW, height: totalH });
  },

  "image-collage-maker": async (p, files) => {
    const up = await needInputs(files, 2, 24, RASTER_EXT, "images");
    const imgs = await Promise.all(up.map(async (f) => (await decodeImageEx(f.bytes, f.name)).frames[0]));
    const cols = Math.max(1, Math.min(8, Math.round(Number(p.columns ?? 2))));
    const cell = Math.max(32, Math.min(1200, Math.round(Number(p.cell_size ?? 300))));
    const gap = Math.max(0, Math.round(Number(p.gap ?? 10)));
    const rows = Math.ceil(imgs.length / cols);
    const w = cols * cell + (cols + 1) * gap;
    const h = rows * cell + (rows + 1) * gap;
    checkDim(w, h);
    const transp = Boolean(p.transparent);
    const bg: [number, number, number, number] = transp ? [0, 0, 0, 0] : hexRgba(p.background, [255, 255, 255, 255]);
    const canvas = makeRgbaImage(w, h, bg);
    const mode = String(p.mode ?? "cover");
    imgs.forEach((im, idx) => {
      const r = Math.floor(idx / cols), c = idx % cols;
      const cx = gap + c * (cell + gap), cy = gap + r * (cell + gap);
      if (mode === "contain") {
        const s = Math.min(cell / im.width, cell / im.height);
        const nw = Math.max(1, Math.round(im.width * s)), nh = Math.max(1, Math.round(im.height * s));
        const res = resizeBilinear(im, nw, nh);
        compositeOver(canvas, res, cx + Math.floor((cell - nw) / 2), cy + Math.floor((cell - nh) / 2));
      } else {
        const s = Math.max(cell / im.width, cell / im.height);
        const nw = Math.max(cell, Math.round(im.width * s)), nh = Math.max(cell, Math.round(im.height * s));
        const res = cropImage(resizeBilinear(im, nw, nh), Math.floor((nw - cell) / 2), Math.floor((nh - cell) / 2), cell, cell);
        compositeOver(canvas, res, cx, cy);
      }
    });
    const enc = await encodeImageEx(canvas, transp ? "png" : String(p.format ?? "png"));
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: enc.mime }), `collage.${enc.ext}`, { width: w, height: h });
  },

  "split-image-grid": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const im = dec.frames[0];
    const cols = Math.max(1, Math.min(12, Math.round(Number(p.columns ?? 3))));
    const rows = Math.max(1, Math.min(12, Math.round(Number(p.rows ?? 3))));
    const tw = Math.floor(im.width / cols), th = Math.floor(im.height / rows);
    if (tw < 1 || th < 1) throw xErr("IMAGE_TOO_SMALL", "Image is too small to split into that grid.");
    const reqFmt = String(p.format ?? "same");
    const fmt = reqFmt === "same" ? (dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase()) : reqFmt;
    const stem = stemName(up[0].name);
    const items: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = cropImage(im, c * tw, r * th, tw, th);
        const enc = await encodeImageEx(tile, fmt);
        items.push({ name: `${stem}-r${r + 1}-c${c + 1}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime });
      }
    }
    return finishFiles(items, "image-pieces.zip", { tiles: items.length });
  },

  "round-image-corners": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const out = roundCornersRgba(dec.frames[0], Number(p.radius ?? 24), String(p.shape ?? "rounded") === "circle");
    const enc = await encodeImageEx(out, "png");
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: "image/png" }), `${stemName(up[0].name)}-rounded.png`);
  },

  "change-image-dpi": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".png", ".jpg", ".jpeg", ".tiff", ".tif"], "PNG, JPG or TIFF image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const dpi = Math.max(1, Math.min(2400, Math.round(Number(p.dpi ?? 300))));
    const fmt = dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase();
    const enc = await encodeImageEx(dec.frames[0], fmt, { dpi });
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: enc.mime }), `${stemName(up[0].name)}-${dpi}dpi.${enc.ext}`, { dpi });
  },

  "favicon-generator": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "square logo or image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const src = dec.frames[0];
    const side = Math.min(src.width, src.height);
    const sq = cropImage(src, Math.floor((src.width - side) / 2), Math.floor((src.height - side) / 2), side, side);
    const rounded = Boolean(p.rounded);
    const makeSq = (sz: number) => {
      const r = resizeBilinear(sq, sz, sz);
      return rounded ? roundCornersRgba(r, Math.round(sz * 0.2), false) : r;
    };
    const entries: Record<string, Uint8Array> = {
      "favicon.ico": encodeIco([makeSq(16), makeSq(32), makeSq(48)]),
      "favicon-16x16.png": (await encodeImageEx(makeSq(16), "png")).bytes,
      "favicon-32x32.png": (await encodeImageEx(makeSq(32), "png")).bytes,
      "apple-touch-icon.png": (await encodeImageEx(makeSq(180), "png")).bytes,
      "android-chrome-192x192.png": (await encodeImageEx(makeSq(192), "png")).bytes,
      "android-chrome-512x512.png": (await encodeImageEx(makeSq(512), "png")).bytes,
      "site.webmanifest": strToU8(JSON.stringify({
        name: "",
        short_name: "",
        icons: [
          { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
        ],
        theme_color: "#ffffff",
        background_color: "#ffffff",
        display: "standalone",
      }, null, 2)),
    };
    const zip = zipSync(entries, { level: 6 });
    return new FileOut(new Blob([zip.slice().buffer], { type: "application/zip" }), "favicons.zip", { files: Object.keys(entries).length });
  },

  "color-palette-extractor": async (p, files) => {
    const up = await needInputs(files, 1, 1, RASTER_EXT, "image");
    const dec = await decodeImageEx(up[0].bytes, up[0].name);
    const src = dec.frames[0];
    const n = Math.max(2, Math.min(16, Math.round(Number(p.colors ?? 6))));
    const totalPx = src.width * src.height;
    const exact = new Map<number, number>();
    for (let i = 0; i < src.rgba.length; i += 4) {
      const key = (src.rgba[i] << 16) | (src.rgba[i + 1] << 8) | src.rgba[i + 2];
      exact.set(key, (exact.get(key) ?? 0) + 1);
      if (exact.size > 256) break;
    }
    let ranked: Array<{ r: number; g: number; b: number; count: number }> = [];
    if (exact.size <= n) {
      ranked = [...exact.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([k, count]) => ({ r: (k >> 16) & 255, g: (k >> 8) & 255, b: k & 255, count }));
    } else {
      const smallW = Math.min(120, src.width);
      const smallH = Math.max(1, Math.min(120, Math.round((src.height * smallW) / src.width)));
      const small = resizeBilinear(src, smallW, smallH);
      const pal = quantize(small.rgba, n, { format: "rgb565" });
      const counts = new Array(pal.length).fill(0);
      for (let i = 0; i < small.rgba.length; i += 4) {
        let bestIdx = 0, bestDist = Infinity;
        for (let k = 0; k < pal.length; k++) {
          const dr = small.rgba[i] - pal[k][0], dg = small.rgba[i + 1] - pal[k][1], db = small.rgba[i + 2] - pal[k][2];
          const d = dr * dr + dg * dg + db * db;
          if (d < bestDist) { bestDist = d; bestIdx = k; }
        }
        counts[bestIdx]++;
      }
      const scale = totalPx / (smallW * smallH);
      ranked = pal
        .map((c, idx) => ({ r: c[0], g: c[1], b: c[2], count: counts[idx] * scale }))
        .filter((x) => x.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, n);
    }
    const colors = ranked.map((c) => ({
      hex: `#${[c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, "0")).join("")}`,
      rgb: [c.r, c.g, c.b],
      percent: Math.round(((c.count * 100) / totalPx) * 10) / 10,
    }));
    const outMode = String(p.output ?? "json");
    if (outMode === "swatch") {
      const swW = Math.max(60 * colors.length, 240), swH = 80;
      const canvas = makeRgbaImage(swW, swH, [255, 255, 255, 255]);
      const colW = Math.floor(swW / colors.length);
      colors.forEach((col, i) => {
        for (let y = 0; y < swH; y++) {
          for (let x = i * colW; x < (i === colors.length - 1 ? swW : (i + 1) * colW); x++) {
            const idx = (y * swW + x) * 4;
            canvas.rgba[idx] = col.rgb[0]; canvas.rgba[idx + 1] = col.rgb[1]; canvas.rgba[idx + 2] = col.rgb[2]; canvas.rgba[idx + 3] = 255;
          }
        }
      });
      const png = await encodeImageEx(canvas, "png");
      return new FileOut(new Blob([png.bytes.slice().buffer], { type: "image/png" }), `${stemName(up[0].name)}-palette.png`);
    }
    const payload = { file: asciiName(up[0].name), colors };
    return new TextOut(JSON.stringify(payload, null, 2), "color-palette.json", "application/json", {
      colors: colors.map((c) => c.hex),
    });
  },
};
