/* Image Collage Maker tool. */
import { compositeOver, makeRgbaImage, resizeBilinear } from "../shared/img-canvas";
import { FileOut } from "../shared/report";
import { needInputs } from "../shared/tabular";
import {
  RASTER_EXT,
  checkDim,
  decodeImageEx,
  encodeImageEx,
  hexRgba,
  reportImageProgress,
  yieldToBrowser,
  type ImgHandler,
} from "./common";

export const COMPOSE_HANDLERS: Record<string, ImgHandler> = {
  "image-collage-maker": async (p, files) => {
    const up = await needInputs(files, 2, 20, RASTER_EXT, "images");
    const imgs = [];
    for (let i = 0; i < up.length; i++) {
      reportImageProgress(Math.round(10 + ((i + 1) / up.length) * 55), `${i + 1} / ${up.length} · ${up[i].name}`);
      await yieldToBrowser();
      imgs.push((await decodeImageEx(up[i].bytes, up[i].name)).frames[0]);
    }
    const rawCols = Math.round(Number(p.columns ?? 0));
    const cols =
      rawCols <= 0 ? Math.max(1, Math.min(imgs.length, Math.round(Math.sqrt(imgs.length) + 0.3))) : Math.min(rawCols, imgs.length);
    const cell = Math.max(1, Math.round(Number(p.cell_size ?? 400)));
    const gap = Math.max(0, Math.round(Number(p.gap ?? 10)));
    const mode = String(p.mode ?? "fill");
    const transp = Boolean(p.transparent);
    const bg: [number, number, number, number] = transp ? [0, 0, 0, 0] : hexRgba(p.background, [255, 255, 255, 255]);
    const rows = Math.ceil(imgs.length / cols);
    const totalW = cols * cell + (cols + 1) * gap;
    const totalH = rows * cell + (rows + 1) * gap;
    checkDim(totalW, totalH);
    const canvas = makeRgbaImage(totalW, totalH, bg);
    for (let idx = 0; idx < imgs.length; idx++) {
      const im = imgs[idx];
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const cellX = gap + c * (cell + gap);
      const cellY = gap + r * (cell + gap);
      if (mode === "fit") {
        const scale = Math.min(cell / im.width, cell / im.height);
        const rw = Math.max(1, Math.round(im.width * scale));
        const rh = Math.max(1, Math.round(im.height * scale));
        const scaled = resizeBilinear(im, rw, rh);
        compositeOver(canvas, scaled, cellX + Math.floor((cell - rw) / 2), cellY + Math.floor((cell - rh) / 2));
      } else {
        const scale = Math.max(cell / im.width, cell / im.height);
        const rw = Math.max(cell, Math.round(im.width * scale));
        const rh = Math.max(cell, Math.round(im.height * scale));
        const scaled = resizeBilinear(im, rw, rh);
        const sx = Math.floor((rw - cell) / 2);
        const sy = Math.floor((rh - cell) / 2);
        const cropped = { width: cell, height: cell, rgba: new Uint8Array(cell * cell * 4) };
        for (let yy = 0; yy < cell; yy++) {
          const srcOff = ((sy + yy) * rw + sx) * 4;
          cropped.rgba.set(scaled.rgba.subarray(srcOff, srcOff + cell * 4), yy * cell * 4);
        }
        compositeOver(canvas, cropped, cellX, cellY);
      }
    }
    reportImageProgress(78);
    await yieldToBrowser();
    const reqFmt = String(p.format ?? "jpg");
    const fmt = transp && reqFmt !== "png" && reqFmt !== "webp" ? "png" : reqFmt;
    const enc = await encodeImageEx(canvas, fmt, { quality: 92 });
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: enc.mime }), `collage.${enc.ext}`, {
      width: totalW,
      height: totalH,
      images: imgs.length,
    });
  },
};
