/* Builds the signature picture used by sign-pdf: hand-drawn strokes or a typed name, in any ink colour, cropped tight. */
import { runtimeT } from "@/i18n/runtime";

export interface SigPoint {
  x: number;
  y: number;
}
export type SigStroke = SigPoint[];

export const INK_COLORS = ["#1d4ed8", "#111827", "#dc2626", "#16a34a", "#7c3aed", "#ea580c"];
const LINE = 3;

export function drawStrokes(ctx: CanvasRenderingContext2D, strokes: SigStroke[], color: string, dx = 0, dy = 0, line = LINE) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = line;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    if (s.length === 0) continue;
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(s[0].x - dx, s[0].y - dy, line / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(s[0].x - dx, s[0].y - dy);
    for (const p of s.slice(1)) ctx.lineTo(p.x - dx, p.y - dy);
    ctx.stroke();
  }
}

const toPng = (c: HTMLCanvasElement) => new Promise<Blob | null>((res) => c.toBlob((b) => res(b), "image/png"));

/** Strokes -> PNG cropped to the drawn area (transparent background), in the chosen colour. */
export async function strokesToPng(strokes: SigStroke[], color: string, line = LINE): Promise<File | null> {
  const pts = strokes.flat();
  if (pts.length === 0) return null;
  const pad = 6 + line;
  const minX = Math.min(...pts.map((p) => p.x)) - pad,
    minY = Math.min(...pts.map((p) => p.y)) - pad;
  const maxX = Math.max(...pts.map((p) => p.x)) + pad,
    maxY = Math.max(...pts.map((p) => p.y)) + pad;
  const c = document.createElement("canvas");
  c.width = Math.max(8, Math.ceil(maxX - minX));
  c.height = Math.max(8, Math.ceil(maxY - minY));
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  drawStrokes(ctx, strokes, color, minX, minY, line);
  const b = await toPng(c);
  return b ? new File([b], "signature.png", { type: "image/png" }) : null;
}

/** Typed name -> PNG in an italic signature style and the chosen colour. */
export const SIGN_FONTS: { label: string; css: string }[] = [
  { label: "Classic", css: 'italic {size}px Georgia, "Times New Roman", serif' },
  { label: "Script", css: 'italic {size}px "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive' },
  { label: "Clean", css: '{size}px "Segoe UI", Arial, sans-serif' },
  { label: "Bold", css: 'italic bold {size}px Georgia, "Times New Roman", serif' },
];

export async function textToPng(text: string, color: string, fontIdx = 0): Promise<File | null> {
  const t = text.trim();
  if (!t) return null;
  const size = 96;
  const font = (SIGN_FONTS[fontIdx] ?? SIGN_FONTS[0]).css.replace("{size}", String(size));
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  probe.font = font;
  const w = Math.ceil(probe.measureText(t).width) + 24;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = Math.ceil(size * 1.5);
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(t, 12, c.height / 2);
  const b = await toPng(c);
  return b ? new File([b], "signature.png", { type: "image/png" }) : null;
}

/** One signature placed on one page. x / y / w are percentages of the page (top-left origin), like every other placer. */
export interface SignStamp {
  id: string;
  page: number;
  x: number;
  y: number;
  w: number;
  /** image height / width */
  ratio: number;
  file: File;
  url: string;
}

export async function imageRatio(file: Blob): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((res, rej) => {
      const el = new Image();
      el.onload = () => res(el.naturalHeight / Math.max(1, el.naturalWidth));
      el.onerror = () => rej(new Error(runtimeT("errors.imageRead")));
      el.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
