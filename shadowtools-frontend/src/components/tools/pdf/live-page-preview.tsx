"use client";

/* Real-time preview on the actual PDF page: pick any page, see the overlay (watermark, page number, ...) exactly where it will land,
 * and drag it to a custom position. Nothing here knows which tool it serves: the caller supplies the overlay as layout ops. */
import { ChevronLeft, ChevronRight, Loader2, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppButton, AppInput, AppSegmentBar } from "@/components/custom";
import { usePdfPagePreview } from "@/components/tools/pdf/image-placer";
import { OverlaySvg, measureText } from "@/components/tools/pdf/overlay-svg";
import type { OverlayOp } from "@/tools/pdf/watermark-styles";
import { cn } from "@/lib/utils";

interface Props {
  pdf: File | null;
  pageCount: number;
  page: number;
  onPageChange: (n: number) => void;
  /** Overlay for a page of the given size in points; return [] when the page is not affected. */
  buildOps: (pageW: number, pageH: number, pageNo: number) => OverlayOp[];
  /** Drag offset, % of the page. */
  offset: { x: number; y: number };
  onOffsetChange: (o: { x: number; y: number }) => void;
  /** True when this page is outside the "Pages" setting, so it will stay untouched. */
  skipped?: boolean;
  bold?: boolean;
  disabled?: boolean;
  /** Extra controls on the toolbar (e.g. "Only this page"). */
  toolbar?: React.ReactNode;
  hint?: string;
  /** Resize handle (bottom-right corner): current value, limits and change callback. Omit to hide the handle. */
  size?: { value: number; min: number; max: number; onChange: (v: number) => void };
  /** Rotate handle above the box. Omit to hide it. */
  angle?: { value: number; onChange: (deg: number) => void };
  /** Whole-page patterns (tiles) have no box to grab, so only dragging works. */
  noBox?: boolean;
}

/** Axis-aligned box (percent of the page, top-left origin) around the overlay, from the same ops the PDF gets. */
function boxOf(ops: OverlayOp[], pageW: number, pageH: number, bold: boolean) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const op of ops) {
    const w = op.type === "rect" ? op.w : measureText(op.text, op.font, op.size, bold);
    const h = op.type === "rect" ? op.h : op.size * 0.8;
    const r = (op.rot * Math.PI) / 180;
    for (const [lx, ly] of [[0, 0], [w, 0], [w, h], [0, h]]) {
      const x = op.x + lx * Math.cos(r) - ly * Math.sin(r);
      const y = op.y + lx * Math.sin(r) + ly * Math.cos(r);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (!Number.isFinite(x0)) return null;
  const pad = 6;
  x0 = Math.max(0, x0 - pad); x1 = Math.min(pageW, x1 + pad); y0 = Math.max(0, y0 - pad); y1 = Math.min(pageH, y1 + pad);
  return { left: (x0 / pageW) * 100, top: (1 - y1 / pageH) * 100, width: ((x1 - x0) / pageW) * 100, height: ((y1 - y0) / pageH) * 100 };
}

export function LivePagePreview({ pdf, pageCount, page, onPageChange, buildOps, offset, onOffsetChange, skipped, bold = true, disabled, toolbar, hint, size, angle, noBox }: Props) {
  const pageNo = Math.min(Math.max(1, page), Math.max(1, pageCount));
  const { page: preview, error } = usePdfPagePreview(pdf, pageNo);
  const [shown, setShown] = useState<NonNullable<typeof preview> | null>(null);
  const [input, setInput] = useState(String(pageNo));
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "size" | "rotate"; sx: number; sy: number; start: { x: number; y: number }; startSize: number; startDist: number } | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => { if (preview) setShown(preview); }, [preview]);
  useEffect(() => { setInput(String(pageNo)); }, [pageNo]);

  if (!pdf) return <p className="text-xs text-muted-foreground">Add a PDF above to preview it here.</p>;
  const view = preview ?? shown;
  const loading = !preview && !error;
  const pageW = view?.widthPt ?? 595;
  const pageH = view ? view.widthPt * view.ratio : 842;
  const ops = view && !skipped ? buildOps(pageW, pageH, pageNo) : [];
  const moved = Math.abs(offset.x) > 0.01 || Math.abs(offset.y) > 0.01;

  const box = !noBox && ops.length ? boxOf(ops, pageW, pageH, bold) : null;
  const centerPx = () => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || !box) return null;
    return { x: r.left + ((box.left + box.width / 2) / 100) * r.width, y: r.top + ((box.top + box.height / 2) / 100) * r.height };
  };
  const begin = (mode: "move" | "size" | "rotate") => (e: React.PointerEvent) => {
    if (disabled || skipped) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const c = centerPx();
    drag.current = { mode, sx: e.clientX, sy: e.clientY, start: offset, startSize: size?.value ?? 0, startDist: c ? Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1 : 1 };
    setActive(true);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const rect = boxRef.current?.getBoundingClientRect();
    if (!d || !rect) return;
    if (d.mode === "move") {
      const clamp = (v: number) => Math.max(-80, Math.min(80, Math.round(v * 10) / 10));
      onOffsetChange({ x: clamp(d.start.x + ((e.clientX - d.sx) / rect.width) * 100), y: clamp(d.start.y + ((e.clientY - d.sy) / rect.height) * 100) });
      return;
    }
    const c = centerPx();
    if (!c) return;
    if (d.mode === "size" && size) {
      const f = (Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1) / d.startDist;
      size.onChange(Math.round(Math.max(size.min, Math.min(size.max, d.startSize * f))));
    } else if (d.mode === "rotate" && angle) {
      let deg = (Math.atan2(-(e.clientY - c.y), e.clientX - c.x) * 180) / Math.PI - 90;
      if (!e.shiftKey) deg = Math.round(deg / 5) * 5;
      deg = ((((deg + 180) % 360) + 360) % 360) - 180;
      angle.onChange(deg);
    }
  };
  const up = () => { drag.current = null; setActive(false); };
  const commitInput = () => {
    const n = Math.round(Number(input));
    onPageChange(Number.isFinite(n) && n >= 1 ? Math.min(n, pageCount) : pageNo);
    setInput(String(Number.isFinite(n) && n >= 1 ? Math.min(n, pageCount) : pageNo));
  };

  return (
    <div className="space-y-3" data-testid="live-preview">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/30 p-1.5 text-xs">
        <div className="inline-flex items-center gap-1" role="group" aria-label="Page">
          <AppButton type="button" size="sm" variant="ghost" disabled={pageNo <= 1} aria-label="Previous page" title="Previous page" onClick={() => onPageChange(pageNo - 1)}><ChevronLeft className="h-4 w-4" /></AppButton>
          <AppInput type="number" inputMode="numeric" min={1} max={pageCount} value={input} aria-label="Go to page" title="Type a page number" data-testid="live-page-input"
            onChange={(e) => setInput(e.target.value)} onBlur={commitInput} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            className="h-8 w-14 rounded-lg px-2 text-center text-xs" />
          <span className="text-muted-foreground">/ {pageCount}</span>
          <AppButton type="button" size="sm" variant="ghost" disabled={pageNo >= pageCount} aria-label="Next page" title="Next page" onClick={() => onPageChange(pageNo + 1)}><ChevronRight className="h-4 w-4" /></AppButton>
        </div>
        <span className="h-5 w-px bg-border" aria-hidden="true" />
        {toolbar}
        <span className="ml-auto inline-flex items-center gap-1">
          {angle && (
            <AppButton type="button" size="sm" variant="ghost" disabled={disabled} aria-label="Rotate 15 degrees" title="Rotate 15°" onClick={() => angle.onChange(((((angle.value + 15 + 180) % 360) + 360) % 360) - 180)}><RotateCw className="h-4 w-4" /></AppButton>
          )}
          <AppButton type="button" size="sm" variant="ghost" disabled={disabled || !moved} aria-label="Reset position" title="Reset position" onClick={() => onOffsetChange({ x: 0, y: 0 })}><RotateCcw className="h-4 w-4" /></AppButton>
        </span>
      </div>
      {pageCount > 1 && <AppSegmentBar count={pageCount} active={pageNo} onSelect={onPageChange} labelFor={(n) => `Page ${n}`} />}

      {error ? (
        <p className="text-xs text-destructive">This page could not be shown.</p>
      ) : !view ? (
        <div className="mx-auto w-full max-w-md animate-pulse rounded-lg border border-border bg-muted/40" style={{ aspectRatio: "1 / 1.414" }} aria-busy="true" />
      ) : (
        <div className="mx-auto w-full max-w-md">
          <div ref={boxRef} className={cn("relative w-full select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm", !skipped && !disabled && "cursor-move touch-none")}
            style={{ aspectRatio: `1 / ${view.ratio}` }} onPointerDown={noBox ? begin("move") : undefined} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="live-page" aria-busy={loading}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={view.url} alt={`Page ${pageNo}`} className={cn("pointer-events-none absolute inset-0 h-full w-full transition duration-200", loading && "opacity-40 blur-[1px]")} draggable={false} />
            {!loading && <OverlaySvg ops={ops} pageW={pageW} pageH={pageH} bold={bold} />}
            {!loading && !skipped && (
              box ? (
                <div className={cn("absolute z-[5] rounded-sm border-2 border-dashed border-primary", active ? "bg-primary/10" : "bg-transparent")}
                  style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%`, cursor: "move" }} onPointerDown={begin("move")} data-testid="live-box">
                </div>
              ) : null
            )}
            {loading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white/40" role="status">
                <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
                <span className="text-xs font-medium text-neutral-700">Loading page {pageNo}…</span>
              </div>
            )}
            {skipped && !loading && <span className="absolute inset-x-3 bottom-3 rounded-md bg-background/90 px-2 py-1.5 text-center text-xs text-muted-foreground shadow">Page {pageNo} is outside “Pages”, so it stays unchanged.</span>}
          </div>
        </div>
      )}
      <p className="text-center text-[11px] text-muted-foreground">{hint ?? "Drag on the page to move it. Fine-tune size and angle in the options below."}</p>
    </div>
  );
}
