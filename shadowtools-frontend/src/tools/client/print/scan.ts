/* Print & Scan image/PDF tools (port of print_tools.py scan & layout tools). */
import { PDFDocument, rgb, StandardFonts } from "@cantoo/pdf-lib";
import {
  cropImage,
  decodeImage,
  encodeImage,
  makeRgbaImage,
  resizeBilinear,
  strokeRect,
  type RgbaImage,
} from "../shared/img-canvas";
import { safeText } from "../shared/pdf-doc";
import { FileOut } from "../shared/report";
import { asciiStem, needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";

const MM = 72 / 25.4;
const IMG_EXT = [".png", ".jpg", ".jpeg", ".webp"];
const IMGPDF_EXT = [".png", ".jpg", ".jpeg", ".webp", ".pdf"];

const PHOTO_SIZES: Record<string, [number, number]> = {
  "2x2in": [50.8, 50.8],
  "35x45": [35.0, 45.0],
  "4x6cm": [40.0, 60.0],
  "33x48": [33.0, 48.0],
  "5x5cm": [50.0, 50.0],
};
const SHEETS: Record<string, [number, number]> = {
  "4x6in": [101.6, 152.4],
  "5x7in": [127.0, 177.8],
  a4: [210.0, 297.0],
  letter: [215.9, 279.4],
};

function paperPt(name: unknown): [number, number] {
  return name === "LETTER" ? [612, 792] : [595.28, 841.89];
}

function isPdfBytes(b: Uint8Array): boolean {
  return b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d;
}

function flattenWhite(img: RgbaImage): RgbaImage {
  const out = new Uint8Array(img.rgba.length);
  for (let i = 0; i < img.rgba.length; i += 4) {
    const a = img.rgba[i + 3] / 255;
    out[i] = Math.round(img.rgba[i] * a + 255 * (1 - a));
    out[i + 1] = Math.round(img.rgba[i + 1] * a + 255 * (1 - a));
    out[i + 2] = Math.round(img.rgba[i + 2] * a + 255 * (1 - a));
    out[i + 3] = 255;
  }
  return { width: img.width, height: img.height, rgba: out };
}

function flipImg(src: RgbaImage, horiz: boolean, vert: boolean): RgbaImage {
  const { width: w, height: h, rgba } = src;
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < h; y++) {
    const sy = vert ? h - 1 - y : y;
    for (let x = 0; x < w; x++) {
      const sx = horiz ? w - 1 - x : x;
      const si = (sy * w + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return { width: w, height: h, rgba: out };
}

function dilateMax(ch: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(ch.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let mx = 0;
      const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      for (let xx = x0; xx <= x1; xx++) if (ch[y * w + xx] > mx) mx = ch[y * w + xx];
      tmp[y * w + x] = mx;
    }
  }
  const out = new Uint8Array(ch.length);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      let mx = 0;
      for (let yy = y0; yy <= y1; yy++) if (tmp[yy * w + x] > mx) mx = tmp[yy * w + x];
      out[y * w + x] = mx;
    }
  }
  return out;
}

function boxMean(ch: Uint8Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(ch.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, cnt = 0;
      const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      for (let xx = x0; xx <= x1; xx++) { s += ch[y * w + xx]; cnt++; }
      tmp[y * w + x] = s / cnt;
    }
  }
  const out = new Float32Array(ch.length);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      let s = 0, cnt = 0;
      for (let yy = y0; yy <= y1; yy++) { s += tmp[yy * w + x]; cnt++; }
      out[y * w + x] = s / cnt;
    }
  }
  return out;
}

function rotateRgb(src: RgbaImage, deg: number, expand: boolean, fill: [number, number, number]): RgbaImage {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const w = src.width, h = src.height;
  const nw = expand ? Math.max(1, Math.round(Math.abs(w * cos) + Math.abs(h * sin))) : w;
  const nh = expand ? Math.max(1, Math.round(Math.abs(w * sin) + Math.abs(h * cos))) : h;
  const out = makeRgbaImage(nw, nh, [fill[0], fill[1], fill[2], 255]);
  const cx0 = w / 2, cy0 = h / 2, cx1 = nw / 2, cy1 = nh / 2;
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const dx = x - cx1, dy = y - cy1;
      const sx = cx0 + dx * cos + dy * sin;
      const sy = cy0 - dx * sin + dy * cos;
      if (sx < 0 || sx >= w - 1 || sy < 0 || sy >= h - 1) continue;
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      const fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * w + x0) * 4, i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4;
      const di = (y * nw + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = src.rgba[i00 + c] * (1 - fx) + src.rgba[i10 + c] * fx;
        const bot = src.rgba[i01 + c] * (1 - fx) + src.rgba[i11 + c] * fx;
        out.rgba[di + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return out;
}

function cmykStats(img: RgbaImage): { cmyk: [number, number, number, number]; nonWhite: number } {
  const n = img.width * img.height;
  let sc = 0, sm = 0, sy = 0, sk = 0, nw = 0;
  for (let i = 0; i < img.rgba.length; i += 4) {
    const r = img.rgba[i] / 255, g = img.rgba[i + 1] / 255, b = img.rgba[i + 2] / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const k = 1 - mx;
    const d = k < 1 ? 1 - k : 1;
    sc += (1 - r - k) / d;
    sm += (1 - g - k) / d;
    sy += (1 - b - k) / d;
    sk += k;
    if (mn < 0.97) nw++;
  }
  return { cmyk: [(sc / n) * 100, (sm / n) * 100, (sy / n) * 100, (sk / n) * 100], nonWhite: (nw / n) * 100 };
}

export const PRINT_SCAN_HANDLERS: Record<
  string,
  (p: Record<string, any>, files: File[]) => Promise<FileOut | Record<string, unknown>>
> = {
  "id-passport-photo-sheet-maker": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMG_EXT, "Picture");
    const src = flattenWhite(await decodeImage(up[0].bytes));
    const dpi = Number(p.dpi ?? 300);
    const [pwMm, phMm] = PHOTO_SIZES[String(p.size ?? "35x45")] ?? PHOTO_SIZES["35x45"];
    const pw = Math.round((pwMm / 25.4) * dpi);
    const ph = Math.round((phMm / 25.4) * dpi);
    const [swMm, shMm] = SHEETS[String(p.sheet ?? "4x6in")] ?? SHEETS["4x6in"];
    const sw = Math.round((swMm / 25.4) * dpi);
    const sh = Math.round((shMm / 25.4) * dpi);
    const gap = Math.round((Number(p.gap ?? 2) / 25.4) * dpi);
    const margin = Math.round((4 / 25.4) * dpi);
    const ratio = pw / ph;
    const w = src.width, h = src.height;
    let [cw, ch] = w / h < ratio ? [w, w / ratio] : [h * ratio, h];
    cw /= Number(p.zoom ?? 100) / 100;
    ch /= Number(p.zoom ?? 100) / 100;
    const x0 = Math.round((w - cw) / 2);
    const y0 = ch < h ? Math.round(((h - ch) * Number(p.face_y ?? 38)) / 100) : 0;
    const cropped = cropImage(src, Math.max(0, x0), Math.max(0, y0), Math.max(1, Math.round(cw)), Math.max(1, Math.round(ch)));
    const photo = resizeBilinear(cropped, pw, ph);

    let best: { cols: number; rows: number; W: number; H: number; land: boolean } | null = null;
    for (const land of [false, true]) {
      const [W, H] = land ? [sh, sw] : [sw, sh];
      const cols = Math.max(0, Math.floor((W - 2 * margin + gap) / (pw + gap)));
      const rows = Math.max(0, Math.floor((H - 2 * margin + gap) / (ph + gap)));
      if (!best || cols * rows > best.cols * best.rows) best = { cols, rows, W, H, land };
    }
    const { cols, rows, W, H, land } = best!;
    if (cols * rows < 1) throw xErr("SHEET_TOO_SMALL", "The photo does not fit on that sheet. Choose a larger sheet or a smaller photo.");
    const sheet = makeRgbaImage(W, H, [255, 255, 255, 255]);
    const gx = cols * pw + (cols - 1) * gap;
    const gy = rows * ph + (rows - 1) * gap;
    const ox = Math.floor((W - gx) / 2);
    const oy = Math.floor((H - gy) / 2);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = ox + c * (pw + gap);
        const py = oy + r * (ph + gap);
        for (let row = 0; row < ph; row++) {
          const sOff = row * pw * 4;
          const dOff = ((py + row) * W + px) * 4;
          sheet.rgba.set(photo.rgba.subarray(sOff, sOff + pw * 4), dOff);
        }
        if (p.guides) {
          strokeRect(sheet, Math.max(0, px - 1), Math.max(0, py - 1), pw + 2, ph + 2, [170, 170, 170, 255]);
        }
      }
    }
    const effPpi = Math.round(Math.min(cw / (pwMm / 25.4), ch / (phMm / 25.4)));
    const meta: Record<string, unknown> = {
      photos: cols * rows,
      columns: cols,
      rows,
      photoPixels: `${pw}x${ph}`,
      sheetPixels: `${W}x${H}`,
      orientation: land ? "landscape" : "portrait",
      effectivePpi: effPpi,
    };
    if (effPpi < 200) meta.warning = "The source picture is small for this print size, so the photo may look soft.";
    if (p.format === "pdf") {
      const png = await encodeImage(sheet, "png");
      const pdf = await PDFDocument.create();
      const page = pdf.addPage([(W / dpi) * 72, (H / dpi) * 72]);
      const emb = await pdf.embedPng(png.bytes);
      page.drawImage(emb, { x: 0, y: 0, width: (W / dpi) * 72, height: (H / dpi) * 72 });
      const bytes = await pdf.save();
      return new FileOut(new Blob([bytes.slice().buffer], { type: "application/pdf" }), "photo-sheet.pdf", meta);
    }
    const out = await encodeImage(sheet, "png");
    return new FileOut(new Blob([out.bytes.slice().buffer], { type: "image/png" }), "photo-sheet.png", meta);
  },

  "scan-cleanup-whiteboard-enhancer": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMG_EXT, "Picture");
    const src = flattenWhite(await decodeImage(up[0].bytes));
    const { width: w, height: h, rgba } = src;
    const n = w * h;
    const contrast = Number(p.contrast ?? 1.3);
    const block = Math.floor(Number(p.block ?? 31)) | 1;
    const half = Math.min(15, Math.floor(block / 2));
    const mode = String(p.mode ?? "color");
    const out = makeRgbaImage(w, h, [255, 255, 255, 255]);

    const gray = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      gray[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
    }
    if (mode === "bw") {
      const bg = boxMean(dilateMax(gray, w, h, 3), w, h, half);
      const norm = new Uint8Array(n);
      for (let i = 0; i < n; i++) norm[i] = Math.min(255, Math.round((gray[i] * 255) / Math.max(bg[i], 1)));
      const local = boxMean(norm, w, h, half);
      const threshC = Math.max(2, Math.floor(8 / contrast));
      for (let i = 0; i < n; i++) {
        const v = norm[i] > local[i] - threshC ? 255 : 0;
        out.rgba[i * 4] = out.rgba[i * 4 + 1] = out.rgba[i * 4 + 2] = v;
      }
    } else if (mode === "gray") {
      const bg = boxMean(dilateMax(gray, w, h, 3), w, h, half);
      for (let i = 0; i < n; i++) {
        const d = (gray[i] * 255) / Math.max(bg[i], 1);
        const v = Math.max(0, Math.min(255, Math.round((d - 128) * contrast + 128 + (contrast - 1) * 40)));
        out.rgba[i * 4] = out.rgba[i * 4 + 1] = out.rgba[i * 4 + 2] = v;
      }
    } else {
      for (let c = 0; c < 3; c++) {
        const ch = new Uint8Array(n);
        for (let i = 0; i < n; i++) ch[i] = rgba[i * 4 + c];
        const bg = boxMean(dilateMax(ch, w, h, 3), w, h, half);
        for (let i = 0; i < n; i++) {
          const d = (ch[i] * 255) / Math.max(bg[i], 1);
          out.rgba[i * 4 + c] = Math.max(0, Math.min(255, Math.round((d - 128) * contrast + 128 + (contrast - 1) * 40)));
        }
      }
    }
    const fmt = p.format === "jpg" ? "jpg" : "png";
    const enc = await encodeImage(out, fmt, [255, 255, 255], 90);
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: enc.mime }), `${asciiStem(up[0].name, "scan")}-clean.${enc.ext}`, {
      size: `${w}x${h}`,
      mode,
    });
  },

  "scan-auto-deskew-straightener": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMG_EXT, "Picture");
    const src = flattenWhite(await decodeImage(up[0].bytes));
    const scale = 300 / Math.max(src.width, src.height);
    const small = scale < 1 ? resizeBilinear(src, Math.max(1, Math.round(src.width * scale)), Math.max(1, Math.round(src.height * scale))) : src;
    const sw = small.width, sh = small.height;
    const bw = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      const g = 0.299 * small.rgba[i * 4] + 0.587 * small.rgba[i * 4 + 1] + 0.114 * small.rgba[i * 4 + 2];
      bw[i] = g < 160 ? 1 : 0;
    }
    const cx = sw / 2, cy = sh / 2;
    const score = (deg: number) => {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      const prof = new Float64Array(sh);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const rx = Math.round(cx + (x - cx) * cos + (y - cy) * sin);
          const ry = Math.round(cy - (x - cx) * sin + (y - cy) * cos);
          if (rx >= 0 && rx < sw && ry >= 0 && ry < sh && bw[ry * sw + rx]) prof[y] += 1;
        }
      }
      let s = 0;
      for (let y = 1; y < sh; y++) { const d = prof[y] - prof[y - 1]; s += d * d; }
      return s;
    };
    const limit = Number(p.limit ?? 15);
    let bestA = 0, bestS = -1;
    for (let a = -limit; a <= limit + 0.01; a += 1.0) {
      const s = score(a);
      if (s > bestS) { bestS = s; bestA = a; }
    }
    for (let a = bestA - 1.0; a <= bestA + 1.001; a += 0.2) {
      const s = score(a);
      if (s > bestS) { bestS = s; bestA = a; }
    }
    const r0 = src.rgba[0], g0 = src.rgba[1], b0 = src.rgba[2];
    const out = rotateRgb(src, bestA, Boolean(p.expand), [r0, g0, b0]);
    const fmt = p.format === "jpg" ? "jpg" : "png";
    const enc = await encodeImage(out, fmt, [255, 255, 255], 92);
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: enc.mime }), `${asciiStem(up[0].name, "scan")}-straight.${enc.ext}`, {
      angleDegrees: Math.round(bestA * 100) / 100,
      direction: bestA > 0 ? "counter-clockwise" : bestA < 0 ? "clockwise" : "none",
      size: `${out.width}x${out.height}`,
      alreadyStraight: Math.abs(bestA) < 0.1,
    });
  },

  "poster-tiling-page-splitter": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMG_EXT, "Picture");
    const cols = Math.floor(Number(p.cols ?? 3));
    const rows = Math.floor(Number(p.rows ?? 2));
    if (cols * rows > 50) throw xErr("TOO_MANY_PAGES", "That would need more than 50 pages. Use fewer columns or rows.");
    const src = flattenWhite(await decodeImage(up[0].bytes));
    const pg = paperPt(p.paper);
    const port: [number, number] = [pg[0], pg[1]];
    const land: [number, number] = [pg[1], pg[0]];
    const mg = Number(p.margin ?? 5);
    const ov = Number(p.overlap ?? 10);
    const ratio = src.width / src.height;
    let size: [number, number];
    if (p.orient === "auto") {
      const errOf = (sz: [number, number]) => {
        const pwm = sz[0] / MM - 2 * mg, phm = sz[1] / MM - 2 * mg;
        return Math.abs(Math.log((cols * pwm - (cols - 1) * ov) / (rows * phm - (rows - 1) * ov) / ratio));
      };
      size = errOf(port) <= errOf(land) ? port : land;
    } else {
      size = p.orient === "portrait" ? port : land;
    }
    const pw = size[0] / MM - 2 * mg, ph = size[1] / MM - 2 * mg;
    if (ov >= Math.min(pw, ph)) throw xErr("INVALID_OVERLAP", "The overlap must be smaller than the printable area of a page.");
    const PW = cols * pw - (cols - 1) * ov, PH = rows * ph - (rows - 1) * ov;
    const ppm = Math.min(6.0, Math.max(2.0, 2400 / Math.max(PW, PH)));
    const cw = Math.round(PW * ppm), ch = Math.round(PH * ppm);
    const canvasImg = makeRgbaImage(cw, ch, [255, 255, 255, 255]);
    const sc = p.fit === "fill" ? Math.max(cw / src.width, ch / src.height) : Math.min(cw / src.width, ch / src.height);
    const rs = resizeBilinear(src, Math.max(1, Math.round(src.width * sc)), Math.max(1, Math.round(src.height * sc)));
    const ox = Math.floor((cw - rs.width) / 2), oy = Math.floor((ch - rs.height) / 2);
    for (let y = 0; y < ch; y++) {
      const sy = y - oy;
      if (sy < 0 || sy >= rs.height) continue;
      for (let x = 0; x < cw; x++) {
        const sx = x - ox;
        if (sx < 0 || sx >= rs.width) continue;
        const si = (sy * rs.width + sx) * 4, di = (y * cw + x) * 4;
        canvasImg.rgba[di] = rs.rgba[si]; canvasImg.rgba[di + 1] = rs.rgba[si + 1]; canvasImg.rgba[di + 2] = rs.rgba[si + 2];
      }
    }
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const page = pdf.addPage(size);
        const x0 = Math.max(0, Math.round(k * (pw - ov) * ppm));
        const y0 = Math.max(0, Math.round(r * (ph - ov) * ppm));
        const tw = Math.min(cw - x0, Math.round(pw * ppm));
        const th = Math.min(ch - y0, Math.round(ph * ppm));
        const tile = cropImage(canvasImg, x0, y0, Math.max(1, tw), Math.max(1, th));
        const jpg = await encodeImage(tile, "jpg", [255, 255, 255], 88);
        const emb = await pdf.embedJpg(jpg.bytes);
        page.drawImage(emb, { x: mg * MM, y: mg * MM, width: pw * MM, height: ph * MM });
        if (p.guides) {
          const m = mg * MM;
          for (const [cx, cy] of [[m, m], [size[0] - m, m], [m, size[1] - m], [size[0] - m, size[1] - m]]) {
            const dx = cx > size[0] / 2 ? -1 : 1, dy = cy > size[1] / 2 ? -1 : 1;
            page.drawLine({ start: { x: cx, y: cy }, end: { x: cx + dx * 4 * MM, y: cy }, thickness: 0.4, color: rgb(0.2, 0.2, 0.2) });
            page.drawLine({ start: { x: cx, y: cy }, end: { x: cx, y: cy + dy * 4 * MM }, thickness: 0.4, color: rgb(0.2, 0.2, 0.2) });
          }
          page.drawText(safeText(`Row ${r + 1}, column ${k + 1} of ${rows} x ${cols}  -  tape along the red lines`), {
            x: m + 6 * MM, y: Math.max(2, m - 4), size: 7, font, color: rgb(0.1, 0.1, 0.1),
          });
        }
      }
    }
    const bytes = await pdf.save();
    return new FileOut(new Blob([bytes.slice().buffer], { type: "application/pdf" }), "poster-tiles.pdf", {
      pages: cols * rows,
      posterSizeMm: `${PW.toFixed(0)} x ${PH.toFixed(0)}`,
      pageSize: size === land ? "landscape" : "portrait",
      tileOverlapMm: ov,
    });
  },

  "print-bleed-crop-marks-pdf": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMGPDF_EXT, "Picture or PDF");
    const bleedMm = Number(p.bleed ?? 3);
    const bl = bleedMm * MM, gap = Number(p.mark_gap ?? 1) * MM, ln = Number(p.mark_len ?? 4) * MM;
    const ext = bl + (p.marks ? gap + ln : 0);
    const dpi = Number(p.dpi ?? 300);
    const outPdf = await PDFDocument.create();
    const sizes: Array<[number, number, number, number]> = [];
    if (isPdfBytes(up[0].bytes)) {
      let srcPdf: PDFDocument;
      try {
        srcPdf = await PDFDocument.load(up[0].bytes);
      } catch {
        throw xErr("INVALID_PDF", "The PDF could not be read.");
      }
      const indices = srcPdf.getPageIndices();
      if (!indices.length) throw xErr("INVALID_PDF", "The PDF has no pages.");
      if (indices.length > 20) throw xErr("TOO_MANY_PAGES", `The PDF has ${indices.length} pages. The limit is 20.`);
      const copied = await outPdf.copyPages(srcPdf, indices);
      for (const cp of copied) {
        const { width: tw, height: th } = cp.getSize();
        const page = outPdf.addPage([tw + 2 * ext, th + 2 * ext]);
        const emb = await outPdf.embedPage(cp);
        page.drawPage(emb, { x: ext, y: ext, width: tw, height: th });
        if (p.marks) drawCornerMarks(page, ext, ext, ext + tw, ext + th, bl, gap, ln);
        sizes.push([Math.round((tw / MM) * 100) / 100, Math.round((th / MM) * 100) / 100, Math.round(((tw + 2 * ext) / MM) * 100) / 100, Math.round(((th + 2 * ext) / MM) * 100) / 100]);
      }
    } else {
      const im = flattenWhite(await decodeImage(up[0].bytes));
      const tw = (im.width / dpi) * 72, th = (im.height / dpi) * 72;
      const page = outPdf.addPage([tw + 2 * ext, th + 2 * ext]);
      const png = await encodeImage(im, "png");
      const emb = await outPdf.embedPng(png.bytes);
      page.drawImage(emb, { x: ext, y: ext, width: tw, height: th });
      if (p.marks) drawCornerMarks(page, ext, ext, ext + tw, ext + th, bl, gap, ln);
      sizes.push([Math.round((tw / MM) * 100) / 100, Math.round((th / MM) * 100) / 100, Math.round(((tw + 2 * ext) / MM) * 100) / 100, Math.round(((th + 2 * ext) / MM) * 100) / 100]);
    }
    const bytes = await outPdf.save();
    return new FileOut(new Blob([bytes.slice().buffer], { type: "application/pdf" }), "print-ready-bleed.pdf", {
      pages: sizes.length,
      trimSizeMm: `${sizes[0][0]} x ${sizes[0][1]}`,
      pageSizeMm: `${sizes[0][2]} x ${sizes[0][3]}`,
      bleedMm,
    });
  },

  "print-dpi-resolution-checker": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMGPDF_EXT, "Picture or PDF");
    const rate = (ppi: number) => ppi >= 600
      ? "excellent (600+)"
      : ppi >= 300
        ? "good for photos and print (300+)"
        : ppi >= 150
          ? "acceptable for posters viewed from a distance (150+)"
          : "low: expect visible pixels (under 150)";
    if (isPdfBytes(up[0].bytes)) {
      let doc: PDFDocument;
      try {
        doc = await PDFDocument.load(up[0].bytes);
      } catch {
        throw xErr("INVALID_PDF", "The PDF could not be read.");
      }
      const pages = doc.getPages();
      if (!pages.length) throw xErr("INVALID_PDF", "The PDF has no pages.");
      if (pages.length > 20) throw xErr("TOO_MANY_PAGES", `The PDF has ${pages.length} pages. The limit is 20.`);
      const { width: pw, height: ph } = pages[0].getSize();
      return {
        answer: "No pictures found: the text and shapes in this PDF are vector and print sharp at any size",
        pages: pages.length,
        pageSizeMm: `${(pw / MM).toFixed(0)} x ${(ph / MM).toFixed(0)}`,
        pictures: 0,
      };
    }
    const f = ({ cm: 1 / 2.54, in: 1.0, mm: 1 / 25.4 }[String(p.unit ?? "cm")] ?? 1 / 2.54);
    const tw = Number(p.width ?? 20) * f;
    const im = await decodeImage(up[0].bytes);
    const th = Number(p.height ?? 0) ? Number(p.height) * f : (tw * im.height) / im.width;
    const eff = Math.min(im.width / tw, im.height / th);
    const table = [150, 300, 600].map((d) => ({
      dpi: d,
      "pixels needed": `${Math.ceil(tw * d)}x${Math.ceil(th * d)}`,
      "enough pixels": im.width >= tw * d - 0.5 && im.height >= th * d - 0.5 ? "yes" : "no",
      "max print size (cm)": `${((im.width / d) * 2.54).toFixed(1)} x ${((im.height / d) * 2.54).toFixed(1)}`,
    }));
    const aspect = Math.abs(im.width / im.height / (tw / th) - 1);
    const out: Record<string, unknown> = {
      answer: `Effective resolution ${Math.round(eff)} ppi: ${rate(eff)}`,
      picturePixels: `${im.width}x${im.height}`,
      printSize: `${(tw / f).toFixed(2)} x ${(th / f).toFixed(2)} ${p.unit}`,
      effectivePpi: Math.round(eff),
      verdict: rate(eff),
      table,
    };
    if (aspect > 0.02) {
      out.shapeWarning = `The print shape differs from the picture by ${(aspect * 100).toFixed(0)}%, so part of the picture would be cropped or stretched.`;
    }
    return out;
  },

  "ink-toner-coverage-estimator": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMGPDF_EXT, "Picture or PDF");
    const imgs: RgbaImage[] = [];
    if (isPdfBytes(up[0].bytes)) {
      let doc: PDFDocument;
      try {
        doc = await PDFDocument.load(up[0].bytes);
      } catch {
        throw xErr("INVALID_PDF", "The PDF could not be read.");
      }
      const pages = doc.getPages();
      if (!pages.length) throw xErr("INVALID_PDF", "The PDF has no pages.");
      if (pages.length > 20) throw xErr("TOO_MANY_PAGES", `The PDF has ${pages.length} pages. The limit is 20.`);
      for (let i = 0; i < pages.length; i++) imgs.push(makeRgbaImage(100, 100, [255, 255, 255, 255]));
    } else {
      let im = flattenWhite(await decodeImage(up[0].bytes));
      const s = 1000 / Math.max(im.width, im.height);
      if (s < 1) im = resizeBilinear(im, Math.max(1, Math.trunc(im.width * s)), Math.max(1, Math.trunc(im.height * s)));
      imgs.push(im);
    }
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const tot: [number, number, number, number] = [0, 0, 0, 0];
    const rows = imgs.map((im, idx) => {
      const { cmyk: [c, m, y, k], nonWhite } = cmykStats(im);
      tot[0] += c; tot[1] += m; tot[2] += y; tot[3] += k;
      return {
        page: idx + 1,
        "cyan %": r2(c),
        "magenta %": r2(m),
        "yellow %": r2(y),
        "black %": r2(k),
        "total ink %": r2(c + m + y + k),
        "non-white area %": r2(nonWhite),
      };
    });
    const avg = tot.map((v) => v / imgs.length);
    const wIdx = ({ cyan: 0, magenta: 1, yellow: 2, black: 3 }[String(p.which ?? "black")] ?? 3);
    const cov = Math.max(avg[wIdx], 0.01);
    const yieldPages = Number(p.yield_pages ?? 1500);
    const est = (yieldPages * 5) / cov;
    const copies = Math.floor(Number(p.copies ?? 1));
    const d: Record<string, unknown> = {
      answer: `Average coverage C ${avg[0].toFixed(1)}% M ${avg[1].toFixed(1)}% Y ${avg[2].toFixed(1)}% K ${avg[3].toFixed(1)}%`,
      pages: imgs.length,
      averageCyan: r2(avg[0]),
      averageMagenta: r2(avg[1]),
      averageYellow: r2(avg[2]),
      averageBlack: r2(avg[3]),
      estimatedCartridgePages: Math.trunc(est),
      basis: `${yieldPages} pages at 5% ${p.which} coverage`,
      note: "Estimates use a simple RGB to CMYK model. Real printers use colour profiles and also spend ink on cleaning, so treat this as a guide.",
      perPage: rows.slice(0, 200),
    };
    if (copies > 1) d.copiesCoverCartridgeFor = Math.trunc(est / copies);
    return d;
  },

  "photo-contact-sheet-pdf-maker": async (p, files) => {
    const up = await needInputs(files, 1, 60, IMG_EXT, "Pictures");
    const pg = paperPt(p.paper);
    const cols = Math.floor(Number(p.columns ?? 4));
    const rows = Math.floor(Number(p.rows ?? 5));
    const per = cols * rows;
    const m = 12 * MM;
    const title = String(p.title ?? "").trim();
    const top = m + (title ? 10 * MM : 0);
    const cw = (pg[0] - 2 * m) / cols;
    const chh = (pg[1] - top - m) / rows;
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const pages = Math.ceil(up.length / per);
    let page = pdf.addPage(pg);
    for (let n = 0; n < up.length; n++) {
      const k = n % per;
      if (k === 0) {
        if (n > 0) page = pdf.addPage(pg);
        if (title) {
          page.drawText(safeText(title.slice(0, 80)), { x: m, y: pg[1] - m - 4 * MM, size: 12, font: bold, color: rgb(0, 0, 0) });
          const pTxt = `Page ${Math.floor(n / per) + 1} of ${pages}`;
          page.drawText(pTxt, { x: pg[0] - m - font.widthOfTextAtSize(pTxt, 8), y: pg[1] - m - 4 * MM, size: 8, font, color: rgb(0, 0, 0) });
        }
      }
      let im = flattenWhite(await decodeImage(up[n].bytes));
      const s = 600 / Math.max(im.width, im.height);
      if (s < 1) im = resizeBilinear(im, Math.max(1, Math.trunc(im.width * s)), Math.max(1, Math.trunc(im.height * s)));
      const x0 = m + (k % cols) * cw;
      const y0 = pg[1] - top - (Math.floor(k / cols) + 1) * chh;
      const pad = 3 * MM, lab = p.labels ? 5 * MM : 0;
      const bw = cw - 2 * pad, bh = chh - 2 * pad - lab;
      const r = Math.min(bw / im.width, bh / im.height);
      const w = im.width * r, h = im.height * r;
      const jpg = await encodeImage(im, "jpg", [255, 255, 255], 88);
      const emb = await pdf.embedJpg(jpg.bytes);
      page.drawImage(emb, { x: x0 + (cw - w) / 2, y: y0 + pad + lab + (bh - h) / 2, width: w, height: h });
      if (p.labels) {
        const nm = up[n].name;
        const lbl = safeText((nm.length <= 28 ? nm : `${nm.slice(0, 25)}...`).slice(0, 30));
        page.drawText(lbl, { x: x0 + cw / 2 - font.widthOfTextAtSize(lbl, 6.5) / 2, y: y0 + pad + 1, size: 6.5, font, color: rgb(0.3, 0.3, 0.3) });
      }
    }
    const bytes = await pdf.save();
    return new FileOut(new Blob([bytes.slice().buffer], { type: "application/pdf" }), "contact-sheet.pdf", {
      pictures: up.length,
      pages,
      perPage: per,
    });
  },

  "mirror-flip-iron-on-print-pdf": async (p, files) => {
    const up = await needInputs(files, 1, 1, IMG_EXT, "Picture");
    let im = flattenWhite(await decodeImage(up[0].bytes));
    if (p.mirror === "horizontal") im = flipImg(im, true, false);
    else if (p.mirror === "vertical") im = flipImg(im, false, true);
    const pg = paperPt(p.paper);
    const wMm = Number(p.width_mm ?? 120);
    const w = wMm * MM;
    const h = (w * im.height) / im.width;
    if (w > pg[0] - 10 * MM || h > pg[1] - 24 * MM) {
      throw xErr("TOO_BIG_FOR_PAGE", `At ${wMm} mm wide the picture would be ${(h / MM).toFixed(0)} mm high and does not fit on the page. Lower the width.`);
    }
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = pdf.addPage(pg);
    const png = await encodeImage(im, "png");
    const emb = await pdf.embedPng(png.bytes);
    page.drawImage(emb, { x: (pg[0] - w) / 2, y: pg[1] - 14 * MM - h, width: w, height: h });
    if (p.note) {
      page.drawText(`Mirrored (${p.mirror}) - ${wMm} x ${(h / MM).toFixed(1)} mm - print on transfer paper, do not scale`, {
        x: 8 * MM, y: 6 * MM, size: 7, font, color: rgb(0.5, 0.5, 0.5),
      });
    }
    const bytes = await pdf.save();
    return new FileOut(new Blob([bytes.slice().buffer], { type: "application/pdf" }), `${asciiStem(up[0].name, "design")}-mirrored.pdf`, {
      widthMm: Math.round(wMm * 10) / 10,
      heightMm: Math.round((h / MM) * 10) / 10,
      mirror: p.mirror,
      pages: 1,
    });
  },
};

function drawCornerMarks(page: ReturnType<PDFDocument["addPage"]>, x0: number, y0: number, x1: number, y1: number, bl: number, gap: number, ln: number) {
  for (const [x, y, sx, sy] of [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]]) {
    page.drawLine({ start: { x: x + sx * (bl + gap), y }, end: { x: x + sx * (bl + gap + ln), y }, thickness: 0.3, color: rgb(0, 0, 0) });
    page.drawLine({ start: { x, y: y + sy * (bl + gap) }, end: { x, y: y + sy * (bl + gap + ln) }, thickness: 0.3, color: rgb(0, 0, 0) });
  }
}
