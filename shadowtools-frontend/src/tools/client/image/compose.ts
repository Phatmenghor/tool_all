/* 7 Merge, Collage, Split Grid, Round Corners, DPI, Favicon & Palette tools (port of image_compose.py). */
import { quantize } from "gifenc";
import { strToU8 } from "fflate";
import { compositeOver, cropImage, makeRgbaImage, resizeBilinear, tryCanvas2d, type RgbaImage } from "../shared/img-canvas";
import { FileOut } from "../shared/report";
import { asciiName, needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { RASTER_EXT, checkDim, decodeImageEx, encodeIco, encodeImageEx, hexRgba, runImageBatch, runImageTextBatch, stemName, type ImgHandler } from "./common";

function roundCornersRgba(im: RgbaImage, radius: number, circle: boolean): RgbaImage {
  const w = im.width, h = im.height;
  const r = circle ? Math.min(w, h) / 2 : Math.max(0, Math.min(Math.min(w, h) / 2, radius));
  const ctxInfo = tryCanvas2d(w, h);
  if (ctxInfo && typeof ImageData !== "undefined") {
    const { ctx } = ctxInfo;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(im.rgba), w, h), 0, 0);
    if (circle || r > 0) {
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = "#000";
      ctx.beginPath();
      if (circle) {
        ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      } else if (typeof ctx.roundRect === "function") {
        ctx.roundRect(0, 0, w, h, r);
      } else {
        ctx.moveTo(r, 0);
        ctx.lineTo(w - r, 0);
        ctx.quadraticCurveTo(w, 0, w, r);
        ctx.lineTo(w, h - r);
        ctx.quadraticCurveTo(w, h, w - r, h);
        ctx.lineTo(r, h);
        ctx.quadraticCurveTo(0, h, 0, h - r);
        ctx.lineTo(0, r);
        ctx.quadraticCurveTo(0, 0, r, 0);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
    return { width: w, height: h, rgba: new Uint8Array(ctx.getImageData(0, 0, w, h).data) };
  }
  const out = new Uint8Array(im.rgba);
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
    const up = await needInputs(files, 2, 30, RASTER_EXT, "images");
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
    const up = await needInputs(files, 2, 30, RASTER_EXT, "images");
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

  "split-image-grid": (p, files) => {
    const cols = Math.max(1, Math.min(12, Math.round(Number(p.columns ?? 3))));
    const rows = Math.max(1, Math.min(12, Math.round(Number(p.rows ?? 3))));
    const reqFmt = String(p.format ?? "same");
    return runImageBatch(
      files,
      20,
      RASTER_EXT,
      "image",
      "image-pieces.zip",
      async (f) => {
        const dec = await decodeImageEx(f.bytes, f.name);
        const im = dec.frames[0];
        const tw = Math.floor(im.width / cols), th = Math.floor(im.height / rows);
        if (tw < 1 || th < 1) throw xErr("IMAGE_TOO_SMALL", "Image is too small to split into that grid.");
        const fmt = reqFmt === "same" ? (dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase()) : reqFmt;
        const stem = stemName(f.name);
        const tiles: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const tile = cropImage(im, c * tw, r * th, tw, th);
            const enc = await encodeImageEx(tile, fmt);
            tiles.push({ name: `${stem}-r${r + 1}-c${c + 1}.${enc.ext}`, bytes: enc.bytes, mime: enc.mime });
          }
        }
        return { files: tiles, folder: stem, rowZipName: `${stem}-pieces.zip`, summary: `${tiles.length} tiles` };
      },
      files.length === 1 ? { tiles: cols * rows } : undefined,
    );
  },

  "round-image-corners": (p, files) => {
    const radius = Number(p.radius ?? 24);
    const circle = String(p.shape ?? "rounded") === "circle";
    return runImageBatch(files, 20, RASTER_EXT, "image", "rounded-images.zip", async (f) => {
      const dec = await decodeImageEx(f.bytes, f.name);
      const out = roundCornersRgba(dec.frames[0], radius, circle);
      const enc = await encodeImageEx(out, "png");
      return { name: `${stemName(f.name)}-rounded.png`, bytes: enc.bytes, mime: "image/png" };
    });
  },

  "change-image-dpi": (p, files) => {
    const dpi = Math.max(1, Math.min(2400, Math.round(Number(p.dpi ?? 300))));
    return runImageBatch(
      files,
      20,
      [".png", ".jpg", ".jpeg", ".tiff", ".tif"],
      "PNG, JPG or TIFF image",
      `images-${dpi}dpi.zip`,
      async (f) => {
        const dec = await decodeImageEx(f.bytes, f.name);
        const im = dec.frames[0];
        const fmt = dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase();
        const enc = await encodeImageEx(im, fmt, { dpi });
        const fromDpi = dec.dpi ? `${dec.dpi[0]} → ` : "";
        return {
          files: [{ name: `${stemName(f.name)}-${dpi}dpi.${enc.ext}`, bytes: enc.bytes, mime: enc.mime }],
          summary: `${fromDpi}${dpi} DPI · ${im.width}×${im.height} px`,
        };
      },
      files.length === 1 ? { dpi } : undefined,
    );
  },

  "favicon-generator": (p, files) => {
    const rounded = Boolean(p.rounded);
    return runImageBatch(
      files,
      20,
      RASTER_EXT,
      "square logo or image",
      "favicons.zip",
      async (f) => {
        const dec = await decodeImageEx(f.bytes, f.name);
        const src = dec.frames[0];
        const side = Math.min(src.width, src.height);
        const sq = cropImage(src, Math.floor((src.width - side) / 2), Math.floor((src.height - side) / 2), side, side);
        const makeSq = (sz: number) => {
          const r = resizeBilinear(sq, sz, sz);
          return rounded ? roundCornersRgba(r, Math.round(sz * 0.2), false) : r;
        };
        const items = [
          { name: "favicon.ico", bytes: encodeIco([makeSq(16), makeSq(32), makeSq(48)]), mime: "image/x-icon" },
          { name: "favicon-16x16.png", bytes: (await encodeImageEx(makeSq(16), "png")).bytes, mime: "image/png" },
          { name: "favicon-32x32.png", bytes: (await encodeImageEx(makeSq(32), "png")).bytes, mime: "image/png" },
          { name: "apple-touch-icon.png", bytes: (await encodeImageEx(makeSq(180), "png")).bytes, mime: "image/png" },
          { name: "android-chrome-192x192.png", bytes: (await encodeImageEx(makeSq(192), "png")).bytes, mime: "image/png" },
          { name: "android-chrome-512x512.png", bytes: (await encodeImageEx(makeSq(512), "png")).bytes, mime: "image/png" },
          {
            name: "site.webmanifest",
            bytes: strToU8(JSON.stringify({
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
            mime: "application/manifest+json",
          },
        ];
        const stem = stemName(f.name);
        return { files: items, folder: stem, rowZipName: `${stem}-favicons.zip`, summary: `${items.length} files` };
      },
      files.length === 1 ? { files: 7 } : undefined,
    );
  },

  "color-palette-extractor": (p, files) => {
    const n = Math.max(2, Math.min(16, Math.round(Number(p.colors ?? 6))));
    const outMode = String(p.output ?? "json");

    async function extractColors(bytes: Uint8Array, name: string) {
      const dec = await decodeImageEx(bytes, name);
      const src = dec.frames[0];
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
      return ranked.map((c) => ({
        hex: `#${[c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, "0")).join("")}`,
        rgb: [c.r, c.g, c.b],
        percent: Math.round(((c.count * 100) / totalPx) * 10) / 10,
      }));
    }

    if (outMode === "swatch") {
      return runImageBatch(files, 20, RASTER_EXT, "image", "color-palettes.zip", async (f) => {
        const colors = await extractColors(f.bytes, f.name);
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
        return { name: `${stemName(f.name)}-palette.png`, bytes: png.bytes, mime: "image/png" };
      });
    }

    return runImageTextBatch(
      files,
      20,
      RASTER_EXT,
      "image",
      async (f) => {
        const colors = await extractColors(f.bytes, f.name);
        const payload = { file: asciiName(f.name), colors };
        return {
          outputName: files.length === 1 ? "color-palette.json" : `${stemName(f.name)}-palette.json`,
          mime: "application/json",
          text: JSON.stringify(payload, null, 2),
          jsonEntry: payload,
          meta: { colors: colors.map((c) => c.hex) },
        };
      },
      "color-palette.json",
      "application/json",
    );
  },
};
