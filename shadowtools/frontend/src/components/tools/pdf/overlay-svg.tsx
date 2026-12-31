"use client";

/** Overlay svg component (pdf area). */
import type { OverlayOp, WatermarkFont } from "@/tools/pdf/watermark-styles";

const FONT_CSS: Record<WatermarkFont, { family: string; style: "normal" | "italic" }> = {
  sans: { family: "Arial, Helvetica, sans-serif", style: "normal" },
  serif: { family: "Georgia, 'Times New Roman', serif", style: "normal" },
  mono: { family: "'Courier New', monospace", style: "normal" },
  script: { family: "Georgia, 'Times New Roman', serif", style: "italic" },
};

let ctx: CanvasRenderingContext2D | null | undefined;
/** Text width in px (== PDF points at that size) using the browser's own metrics, close to the standard PDF fonts. */
export function measureText(text: string, font: WatermarkFont, size: number, bold = true): number {
  if (ctx === undefined) ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  const f = FONT_CSS[font];
  if (!ctx) return text.length * size * 0.6;
  ctx.font = `${f.style} ${bold ? "bold" : "normal"} ${size}px ${f.family}`;
  return ctx.measureText(text).width;
}

/** Paints layout ops (PDF points, origin bottom-left) as an SVG that stretches over a page picture. */
export function OverlaySvg({
  ops,
  pageW,
  pageH,
  boost = 1,
  bold = true,
  shadow = false,
  outline = false,
  outlineColor = "#000000",
}: {
  ops: OverlayOp[];
  pageW: number;
  pageH: number;
  boost?: number;
  bold?: boolean;
  shadow?: boolean;
  outline?: boolean;
  outlineColor?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${pageW} ${pageH}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {ops.map((op, i) =>
        op.type === "rect" ? (
          <rect
            key={i}
            transform={`translate(${op.x} ${pageH - op.y}) rotate(${-op.rot})`}
            x={0}
            y={-op.h}
            width={op.w}
            height={op.h}
            fill={op.fill ? op.color : "none"}
            fillOpacity={Math.min(1, op.opacity * boost)}
            stroke={op.fill ? "none" : op.color}
            strokeWidth={op.border}
            strokeOpacity={Math.min(1, op.opacity * boost)}
          />
        ) : (
          <text
            key={i}
            transform={`translate(${op.x} ${pageH - op.y}) rotate(${-op.rot})`}
            fontSize={op.size}
            fontFamily={FONT_CSS[op.font].family}
            fontStyle={FONT_CSS[op.font].style}
            fontWeight={bold ? 700 : 400}
            fill={op.color}
            fillOpacity={Math.min(1, op.opacity * boost)}
            stroke={outline ? outlineColor : undefined}
            strokeWidth={outline ? Math.max(1.5, op.size * 0.06) : undefined}
            strokeOpacity={outline ? Math.min(1, op.opacity * boost) : undefined}
            strokeLinejoin={outline ? "round" : undefined}
            paintOrder={outline ? "stroke fill" : undefined}
            style={{
              whiteSpace: "pre",
              filter: shadow ? "drop-shadow(0 1px 2px rgba(0,0,0,0.45))" : undefined,
            }}
          >
            {op.text}
          </text>
        ),
      )}
    </svg>
  );
}
