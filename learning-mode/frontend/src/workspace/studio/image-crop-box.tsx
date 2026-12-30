"use client";

/* The draggable crop box drawn over the original image (image-pixel coordinates). Move it, pull any edge or corner; Shift is not needed, the aspect lock comes from the presets. */
import { useRef } from "react";
import { dragCrop, type CropHandle, type Rect, type Size } from "./image-view-math";

interface Props {
  rect: Rect;
  image: Size;
  aspect: number | null;
  scale: number;
  onChange: (rect: Rect) => void;
  label: string;
}

const HANDLES: { id: CropHandle; style: React.CSSProperties; cursor: string }[] = [
  { id: "nw", style: { left: 0, top: 0 }, cursor: "nwse-resize" },
  { id: "n", style: { left: "50%", top: 0 }, cursor: "ns-resize" },
  { id: "ne", style: { left: "100%", top: 0 }, cursor: "nesw-resize" },
  { id: "e", style: { left: "100%", top: "50%" }, cursor: "ew-resize" },
  { id: "se", style: { left: "100%", top: "100%" }, cursor: "nwse-resize" },
  { id: "s", style: { left: "50%", top: "100%" }, cursor: "ns-resize" },
  { id: "sw", style: { left: 0, top: "100%" }, cursor: "nesw-resize" },
  { id: "w", style: { left: 0, top: "50%" }, cursor: "ew-resize" },
];

/** Draggable crop rectangle drawn over the image. */
export function ImageCropBox({ rect, image, aspect, scale, onChange, label }: Props) {
  const drag = useRef<{ handle: CropHandle; x: number; y: number; start: Rect } | null>(null);
  const inv = 1 / Math.max(scale, 0.001);

  const begin = (handle: CropHandle) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    drag.current = { handle, x: e.clientX, y: e.clientY, start: rect };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    onChange(dragCrop(d.handle, d.start, (e.clientX - d.x) * inv, (e.clientY - d.y) * inv, image, aspect, Math.max(2, 12 * inv)));
  };
  const end = () => {
    drag.current = null;
  };
  const step = (e: React.KeyboardEvent) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!k) return;
    e.preventDefault();
    const n = (e.shiftKey ? 10 : 1) * Math.max(1, Math.round(inv));
    onChange(dragCrop("move", rect, k[0] * n, k[1] * n, image, aspect));
  };

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const hs = 18 * inv;
  return (
    <div className="absolute inset-0" data-stage-nopan data-testid="crop-layer">
      <div
        role="group"
        aria-label={label}
        tabIndex={0}
        data-testid="crop-box"
        onPointerDown={begin("move")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={step}
        className="absolute cursor-move touch-none outline-none"
        style={{
          left: pct(rect.x, image.w),
          top: pct(rect.y, image.h),
          width: pct(rect.w, image.w),
          height: pct(rect.h, image.h),
          boxShadow: "0 0 0 100000px hsl(var(--overlay) / 0.58)",
          outline: `${Math.max(1, 1.5 * inv)}px solid hsl(var(--ring))`,
        }}
      >
        {[33.333, 66.667].map((p) => (
          <span
            key={`v${p}`}
            className="pointer-events-none absolute top-0 h-full bg-ring/50"
            style={{ left: `${p}%`, width: Math.max(1, inv) }}
          />
        ))}
        {[33.333, 66.667].map((p) => (
          <span
            key={`h${p}`}
            className="pointer-events-none absolute left-0 w-full bg-ring/50"
            style={{ top: `${p}%`, height: Math.max(1, inv) }}
          />
        ))}
        {HANDLES.map((h) => (
          <span
            key={h.id}
            data-testid={`crop-handle-${h.id}`}
            onPointerDown={begin(h.id)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            className="absolute touch-none rounded-[2px] border border-ring bg-card"
            style={{ ...h.style, width: hs, height: hs, marginLeft: -hs / 2, marginTop: -hs / 2, cursor: h.cursor }}
          />
        ))}
      </div>
    </div>
  );
}
