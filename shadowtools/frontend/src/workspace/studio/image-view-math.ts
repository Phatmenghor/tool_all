/* Pure geometry for the image studio: zoom and pan maths, and the crop box. No DOM, so it is unit tested. */

export interface Size {
  w: number;
  h: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Where the content sits: `x`/`y` move its centre away from the centre of the stage (screen pixels). */
export interface View {
  scale: number;
  x: number;
  y: number;
}

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 32;

/** Keeps a number between a minimum and a maximum. */
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Keeps the zoom level inside the allowed range. */
export const clampZoom = (z: number) => clamp(z, MIN_ZOOM, MAX_ZOOM);

/** Scale that shows all of `content` inside `box` with a little air around it. Small images are enlarged up to `cap`. */
export function fitScale(box: Size, content: Size, pad = 0.94, cap = 6): number {
  if (box.w <= 0 || box.h <= 0 || content.w <= 0 || content.h <= 0) return 1;
  return clampZoom(Math.min((box.w * pad) / content.w, (box.h * pad) / content.h, cap));
}

/** Zoom to `next` while the point under (cx, cy) (relative to the stage centre) stays where it is. */
export function zoomAt(view: View, next: number, cx: number, cy: number): View {
  const scale = clampZoom(next);
  const ratio = scale / view.scale;
  return { scale, x: cx - (cx - view.x) * ratio, y: cy - (cy - view.y) * ratio };
}

/** Pinch: new view from the two finger positions now and at the start of the gesture. */
export function pinchView(start: View, startA: [number, number], startB: [number, number], a: [number, number], b: [number, number]): View {
  const d0 = Math.hypot(startA[0] - startB[0], startA[1] - startB[1]) || 1;
  const d1 = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
  const scale = clampZoom(start.scale * (d1 / d0));
  const m0: [number, number] = [(startA[0] + startB[0]) / 2, (startA[1] + startB[1]) / 2];
  const m1: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const ratio = scale / start.scale;
  return { scale, x: m1[0] - (m0[0] - start.x) * ratio, y: m1[1] - (m0[1] - start.y) * ratio };
}

export type CropHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw" | "move";

/** The crop rectangle after dragging `handle` by (dx, dy) image pixels, kept inside `bounds`, optionally locked to `aspect` (width / height). */
export function dragCrop(handle: CropHandle, start: Rect, dx: number, dy: number, bounds: Size, aspect: number | null, min = 4): Rect {
  const W = bounds.w;
  const H = bounds.h;
  if (handle === "move") {
    return { ...start, x: clamp(start.x + dx, 0, Math.max(0, W - start.w)), y: clamp(start.y + dy, 0, Math.max(0, H - start.h)) };
  }
  const hasW = handle.includes("w");
  const hasE = handle.includes("e");
  const hasN = handle.includes("n");
  const hasS = handle.includes("s");
  let l = start.x;
  let t = start.y;
  let r = start.x + start.w;
  let b = start.y + start.h;
  if (hasW) l = clamp(l + dx, 0, r - min);
  if (hasE) r = clamp(r + dx, l + min, W);
  if (hasN) t = clamp(t + dy, 0, b - min);
  if (hasS) b = clamp(b + dy, t + min, H);
  if (!aspect) return { x: l, y: t, w: r - l, h: b - t };

  const anchorX = hasW ? start.x + start.w : start.x;
  const anchorY = hasN ? start.y + start.h : start.y;
  const maxW = hasW ? anchorX : W - anchorX;
  const maxH = hasN ? anchorY : H - anchorY;
  const horiz = hasW || hasE;
  const vert = hasN || hasS;
  let w = r - l;
  let h = b - t;

  if (horiz && vert) {
    if (Math.abs(h - start.h) * aspect > Math.abs(w - start.w)) w = h * aspect;
    else h = w / aspect;
    if (w > maxW) {
      w = maxW;
      h = w / aspect;
    }
    if (h > maxH) {
      h = maxH;
      w = h * aspect;
    }
    w = Math.max(w, min);
    h = Math.max(h, min / aspect);
    return { x: hasW ? anchorX - w : anchorX, y: hasN ? anchorY - h : anchorY, w, h };
  }
  if (horiz) {
    const cy = start.y + start.h / 2;
    w = Math.min(w, maxW);
    h = w / aspect;
    const maxHc = 2 * Math.min(cy, H - cy);
    if (h > maxHc) {
      h = maxHc;
      w = h * aspect;
    }
    w = Math.max(w, min);
    h = w / aspect;
    return { x: hasW ? anchorX - w : anchorX, y: cy - h / 2, w, h };
  }
  const cx = start.x + start.w / 2;
  h = Math.min(h, maxH);
  w = h * aspect;
  const maxWc = 2 * Math.min(cx, W - cx);
  if (w > maxWc) {
    w = maxWc;
    h = w / aspect;
  }
  h = Math.max(h, min);
  w = h * aspect;
  return { x: cx - w / 2, y: hasN ? anchorY - h : anchorY, w, h };
}

/** The largest box with `aspect` that fits inside `rect`, centred on it (used when an aspect preset is chosen). */
export function fitAspect(rect: Rect, aspect: number, bounds: Size): Rect {
  let w = rect.w;
  let h = w / aspect;
  if (h > rect.h) {
    h = rect.h;
    w = h * aspect;
  }
  w = Math.min(w, bounds.w);
  h = Math.min(h, bounds.h);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return { x: clamp(cx - w / 2, 0, bounds.w - w), y: clamp(cy - h / 2, 0, bounds.h - h), w, h };
}

export type CropUnit = "percent" | "pixels";

/** The crop option values as a pixel rectangle on an image of the given size. */
export function cropRectFromValues(v: { unit?: unknown; x?: unknown; y?: unknown; width?: unknown; height?: unknown }, img: Size): Rect {
  const pct = String(v.unit ?? "percent") !== "pixels";
  const num = (n: unknown, d: number) => (n === undefined || n === "" || Number.isNaN(Number(n)) ? d : Number(n));
  const sx = pct ? img.w / 100 : 1;
  const sy = pct ? img.h / 100 : 1;
  const x = clamp(num(v.x, 0) * sx, 0, img.w - 1);
  const y = clamp(num(v.y, 0) * sy, 0, img.h - 1);
  const w = clamp(num(v.width, pct ? 100 : img.w) * sx, 1, img.w - x);
  const h = clamp(num(v.height, pct ? 100 : img.h) * sy, 1, img.h - y);
  return { x, y, w, h };
}

/** A pixel rectangle as crop option values in the chosen unit (percent keeps two decimals, pixels are whole). */
export function cropValuesFromRect(rect: Rect, unit: CropUnit, img: Size): { x: number; y: number; width: number; height: number } {
  if (unit === "pixels")
    return {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.max(1, Math.round(rect.w)),
      height: Math.max(1, Math.round(rect.h)),
    };
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    x: r2((rect.x / img.w) * 100),
    y: r2((rect.y / img.h) * 100),
    width: Math.max(0.01, r2((rect.w / img.w) * 100)),
    height: Math.max(0.01, r2((rect.h / img.h) * 100)),
  };
}

/** Formats a zoom ratio as a percent label. */
export const formatPercent = (v: number) => `${Math.round(v * 100)}%`;
