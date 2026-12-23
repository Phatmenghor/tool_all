"use client";

/* Visual placement for add-text-to-pdf: the chosen PDF page is drawn as a picture with the text on top, in the same
 * font (Helvetica), size and colour the PDF will get. Drag the text to move it, drag the corner dot to change the font
 * size, or use the arrow keys. X / Y are the top-left corner of the text block as a % of the page, exactly what the
 * PDF engine uses, so the preview is where the text lands on every selected page. */
import { Loader2, Move } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { clamp, firstPageOf, usePdfPagePreview } from "@/components/tools/pdf/image-placer";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

export interface TextPlacement { xPercent: number; yPercent: number; fontSize: number }

interface Props {
  pdf: File | null;
  text: string;
  color: string;
  pages: string;
  placement: TextPlacement;
  disabled?: boolean;
  /** True while the user has not positioned the text: it is then placed at the bottom right of the page. */
  autoPlace?: boolean;
  onChange: (p: TextPlacement) => void;
}

const MIN_SIZE = 8;
const MAX_SIZE = 72;
const POS_MAX = 95;
// Helvetica's ascent is ~0.718 em, a browser line box at line-height 1.3 puts the baseline ~0.997 em down: lift by the gap
const BASELINE_LIFT_EM = 0.28;

type Preset = { label: string; x: (w: number) => number; y: (h: number) => number };
const TEXT_PRESETS: Preset[] = [
  { label: "Top left", x: () => 5, y: () => 5 },
  { label: "Top center", x: (w) => (100 - w) / 2, y: () => 5 },
  { label: "Top right", x: (w) => 95 - w, y: () => 5 },
  { label: "Center", x: (w) => (100 - w) / 2, y: (h) => (100 - h) / 2 },
  { label: "Bottom left", x: () => 5, y: (h) => 95 - h },
  { label: "Bottom center", x: (w) => (100 - w) / 2, y: (h) => 95 - h },
  { label: "Bottom right", x: (w) => 95 - w, y: (h) => 95 - h },
];

export function TextPlacer({ pdf, text, color, pages, placement, disabled, autoPlace = false, onChange }: Props) {
  const tr = usePdfUi();
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const [textSize, setTextSize] = useState({ w: 0, h: 0 }); // text block size as % of the page
  const drag = useRef<{ mode: "move" | "resize"; startX: number; startY: number; start: TextPlacement } | null>(null);
  const pageNo = firstPageOf(pages);
  const { page, error } = usePdfPagePreview(pdf, pageNo);
  const shown = (text || "").trim() ? text : tr("Your text");

  // follow the preview's on-screen width: font px = pt * (screen px per PDF point)
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    ro.observe(el);
    setBoxWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [page]);

  const pxPerPt = page && boxWidth ? boxWidth / page.widthPt : 0;
  const fontPx = placement.fontSize * pxPerPt;

  // measure the text block (as % of the page) for the quick positions and to keep it on the page
  useEffect(() => {
    const t = textRef.current;
    const b = boxRef.current;
    if (!t || !b || !b.clientWidth || !b.clientHeight) return;
    setTextSize({ w: (t.offsetWidth / b.clientWidth) * 100, h: (t.offsetHeight / b.clientHeight) * 100 });
  }, [shown, fontPx, boxWidth]);

  // default spot: bottom right, once the text block has been measured on the page
  useEffect(() => {
    if (!autoPlace || !page || textSize.w <= 0) return;
    onChange({
      fontSize: placement.fontSize,
      xPercent: Math.round(clamp(95 - textSize.w, 0, POS_MAX)),
      yPercent: Math.round(clamp(95 - textSize.h, 0, POS_MAX)),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlace, page, textSize.w, textSize.h]);

  if (!pdf) return <p className="text-xs text-muted-foreground">{tr("Add a PDF above to place the text on its page.")}</p>;
  if (error) return <p className="text-xs text-destructive">{tr("This page could not be shown. You can still use the number fields below.")}</p>;
  if (!page) return <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Loading page {pageNo}…</p>;

  const fit = (p: TextPlacement): TextPlacement => {
    const size = Math.round(clamp(p.fontSize, MIN_SIZE, MAX_SIZE));
    const scale = size / Math.max(1, placement.fontSize);
    const w = textSize.w * scale;
    const h = textSize.h * scale;
    return {
      fontSize: size,
      xPercent: Math.round(clamp(p.xPercent, 0, Math.max(0, Math.min(POS_MAX, 100 - w)))),
      yPercent: Math.round(clamp(p.yPercent, 0, Math.max(0, Math.min(POS_MAX, 100 - h)))),
    };
  };

  const onPointerDown = (mode: "move" | "resize") => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, startX: e.clientX, startY: e.clientY, start: placement };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const box = boxRef.current?.getBoundingClientRect();
    if (!d || !box) return;
    const dx = ((e.clientX - d.startX) / box.width) * 100;
    const dy = ((e.clientY - d.startY) / box.height) * 100;
    if (d.mode === "move") {
      onChange(fit({ ...d.start, xPercent: d.start.xPercent + dx, yPercent: d.start.yPercent + dy }));
    } else {
      // dragging the corner down / right grows the text: the change follows the block's own height
      const startH = Math.max(1, textSize.h * (d.start.fontSize / Math.max(1, placement.fontSize)));
      onChange(fit({ ...d.start, fontSize: d.start.fontSize * (1 + dy / startH) }));
    }
  };
  const onPointerUp = () => { drag.current = null; };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (disabled) return;
    if (e.key === "+" || e.key === "=" || e.key === "-") {
      e.preventDefault();
      onChange(fit({ ...placement, fontSize: placement.fontSize + (e.key === "-" ? -1 : 1) }));
      return;
    }
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    onChange(fit({ ...placement, xPercent: placement.xPercent + m[0], yPercent: placement.yPercent + m[1] }));
  };

  return (
    <div className="space-y-2.5" data-testid="text-placer">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("Quick positions")}>
        {TEXT_PRESETS.map((p) => (
          <button key={tr(p.label)} type="button" disabled={disabled}
            className="rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs font-medium transition hover:border-primary/60 hover:text-primary disabled:opacity-50"
            onClick={() => onChange(fit({ ...placement, xPercent: p.x(textSize.w), yPercent: p.y(textSize.h) }))}>
            {tr(p.label)}
          </button>
        ))}
      </div>
      <div className="mx-auto w-full max-w-md">
        <div ref={boxRef} className="relative w-full select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm"
          style={{ aspectRatio: `1 / ${page.ratio}` }} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.url} alt={tr("Page {{n}}", { n: pageNo })} className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
          {fontPx > 0 && (
            <div
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={tr("Text position: drag to move, arrow keys to nudge, + and - change the size")}
              aria-valuetext={`${placement.xPercent}% from left, ${placement.yPercent}% from top, ${placement.fontSize} pt`}
              className={cn("absolute cursor-move touch-none rounded-sm ring-2 ring-primary/70 ring-offset-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary", disabled && "cursor-not-allowed")}
              style={{ left: `${placement.xPercent}%`, top: `${placement.yPercent}%` }}
              onPointerDown={onPointerDown("move")}
              onKeyDown={onKeyDown}
              data-testid="text-placer-text"
            >
              <div
                ref={textRef}
                className="pointer-events-none whitespace-pre"
                style={{ fontFamily: "Helvetica, Arial, sans-serif", fontSize: `${fontPx}px`, lineHeight: 1.3, color, marginTop: `-${BASELINE_LIFT_EM}em`, paddingBottom: `${BASELINE_LIFT_EM}em` }}
              >
                {shown}
              </div>
              <span className="pointer-events-none absolute -left-2.5 -top-2.5 rounded bg-primary p-0.5 text-primary-foreground" aria-hidden="true"><Move className="h-3 w-3" /></span>
              <span
                className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-primary shadow"
                onPointerDown={onPointerDown("resize")}
                aria-hidden="true"
                data-testid="text-placer-resize"
              />
            </div>
          )}
        </div>
      </div>
      <p className="text-center text-[11px] text-muted-foreground">
        Page {pageNo} preview · drag to move · drag the corner dot to change the size · arrow keys nudge (Shift = 5%), + / − change the size. The same spot is used on every selected page.
      </p>
    </div>
  );
}
