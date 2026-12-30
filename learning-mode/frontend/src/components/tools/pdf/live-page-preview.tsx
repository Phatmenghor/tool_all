"use client";

/* Real-time preview on the actual PDF page: pick any page, see the overlay (watermark, page number, ...) exactly where it will land,
 * and drag it to a custom position. Nothing here knows which tool it serves: the caller supplies the overlay as layout ops. */
import { AppImage } from "@/components/custom/app-image";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { AlertTriangle, ChevronLeft, ChevronRight, Grid3X3, Loader2, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppAlert, AppButton, AppIconButton, AppInput, AppSegmentBar } from "@/components/custom";
import { usePdfPagePreview } from "@/components/tools/pdf/use-pdf-page-preview";
import { OverlaySvg, measureText } from "@/components/tools/pdf/overlay-svg";
import type { OverlayOp } from "@/tools/pdf/watermark-styles";
import { cn } from "@/lib/utils";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

interface Props {
  pdf: File | null;
  password?: string;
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
  /** Optional message shown in the skipped banner (e.g. when a page filter matches nothing). */
  skippedText?: string;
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
  shadow?: boolean;
  outline?: boolean;
  outlineColor?: string;
}

/** Axis-aligned box (percent of the page, top-left origin) around the overlay, from the same ops the PDF gets. */
function boxOf(ops: OverlayOp[], pageW: number, pageH: number, bold: boolean) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const op of ops) {
    const w = op.type === "rect" ? op.w : measureText(op.text, op.font, op.size, bold);
    const h = op.type === "rect" ? op.h : op.size * 0.8;
    const r = (op.rot * Math.PI) / 180;
    for (const [lx, ly] of [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ]) {
      const x = op.x + lx * Math.cos(r) - ly * Math.sin(r);
      const y = op.y + lx * Math.sin(r) + ly * Math.cos(r);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (!Number.isFinite(x0)) return null;
  const pad = 6;
  x0 = Math.max(0, x0 - pad);
  x1 = Math.min(pageW, x1 + pad);
  y0 = Math.max(0, y0 - pad);
  y1 = Math.min(pageH, y1 + pad);
  return { left: (x0 / pageW) * 100, top: (1 - y1 / pageH) * 100, width: ((x1 - x0) / pageW) * 100, height: ((y1 - y0) / pageH) * 100 };
}

export function LivePagePreview({
  pdf,
  password,
  pageCount,
  page,
  onPageChange,
  buildOps,
  offset,
  onOffsetChange,
  skipped,
  skippedText,
  bold = true,
  disabled,
  toolbar,
  hint,
  size,
  angle,
  noBox,
  shadow = false,
  outline = false,
  outlineColor = "#000000",
}: Props) {
  const tr = usePdfUi();
  const pageNo = Math.min(Math.max(1, page), Math.max(1, pageCount));
  const { page: preview, error } = usePdfPagePreview(pdf, pageNo, password);
  const [shown, setShown] = useState<NonNullable<typeof preview> | null>(null);
  const [input, setInput] = useState(String(pageNo));
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    mode: "move" | "size" | "rotate";
    sx: number;
    sy: number;
    start: { x: number; y: number };
    startSize: number;
    startDist: number;
  } | null>(null);
  const [active, setActive] = useState(false);
  const [showGrid, setShowGrid] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (preview) setShown(preview);
  }, [preview]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setInput(String(pageNo));
  }, [pageNo]);

  if (!pdf) return <p className="text-xs text-muted-foreground">{tr("Add a PDF above to preview it here.")}</p>;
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
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    const c = centerPx();
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    drag.current = {
      mode,
      sx: e.clientX,
      sy: e.clientY,
      start: offset,
      startSize: size?.value ?? 0,
      startDist: c ? Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1 : 1,
    };
    setActive(true);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const rect = boxRef.current?.getBoundingClientRect();
    if (!d || !rect) return;
    if (d.mode === "move") {
      const clamp = (v: number) => Math.max(-80, Math.min(80, Math.round(v * 10) / 10));
      onOffsetChange({
        x: clamp(d.start.x + ((e.clientX - d.sx) / rect.width) * 100),
        y: clamp(d.start.y + ((e.clientY - d.sy) / rect.height) * 100),
      });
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
  const up = () => {
    drag.current = null;
    setActive(false);
  };
  const commitInput = () => {
    const n = Math.round(Number(input));
    onPageChange(Number.isFinite(n) && n >= 1 ? Math.min(n, pageCount) : pageNo);
    setInput(String(Number.isFinite(n) && n >= 1 ? Math.min(n, pageCount) : pageNo));
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="live-preview">
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/70 bg-muted/30 p-1.5 text-xs">
        <div className="inline-flex items-center gap-1" role="group" aria-label={tr("Page")}>
          <AppIconButton
            variant="ghost"
            disabled={pageNo <= 1}
            label={tr("Previous page")}
            className="h-[var(--control-sm)] w-[var(--control-sm)]"
            onClick={() => onPageChange(pageNo - 1)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </AppIconButton>
          <AppInput
            type="number"
            inputMode="numeric"
            min={1}
            max={pageCount}
            value={input}
            aria-label={tr("Go to page")}
            title={tr("Type a page number")}
            data-testid="live-page-input"
            onChange={(e) => setInput(e.target.value)}
            onBlur={commitInput}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className="h-[var(--control-sm)] w-12 rounded-lg px-1.5 text-center text-xs tabular-nums"
          />
          <span className="tabular-nums text-muted-foreground">/ {pageCount}</span>
          <AppIconButton
            variant="ghost"
            disabled={pageNo >= pageCount}
            label={tr("Next page")}
            className="h-[var(--control-sm)] w-[var(--control-sm)]"
            onClick={() => onPageChange(pageNo + 1)}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </AppIconButton>
        </div>
        <span className="hidden h-5 w-px bg-border sm:inline-block" aria-hidden="true" />
        {toolbar}
        <span className="ml-auto inline-flex flex-wrap items-center gap-1.5">
          <AppButton
            type="button"
            size="sm"
            variant={showGrid ? "default" : "outline"}
            disabled={disabled}
            aria-label={tr("Toggle alignment grid")}
            title={tr("Toggle grid")}
            data-testid="live-grid-toggle"
            leftIcon={<Grid3X3 className="h-3.5 w-3.5" />}
            onClick={() => setShowGrid((g) => !g)}
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            {tr("Grid")}
          </AppButton>
          {angle && (
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              aria-label={tr("Rotate 15 degrees")}
              title={tr("Rotate 15°")}
              leftIcon={<RotateCw className="h-3.5 w-3.5" />}
              onClick={() => angle.onChange(((((angle.value + 15 + 180) % 360) + 360) % 360) - 180)}
              className="h-[var(--control-sm)] px-2.5 text-xs"
            >
              +15°
            </AppButton>
          )}
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !moved}
            aria-label={tr("Reset position")}
            title={tr("Reset position")}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => onOffsetChange({ x: 0, y: 0 })}
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            {tr("Reset")}
          </AppButton>
        </span>
      </div>
      {pageCount > 1 && (
        <AppSegmentBar count={pageCount} active={pageNo} onSelect={onPageChange} labelFor={(n) => tr("Page {{n}}", { n })} />
      )}

      {error ? (
        <AppAlert look="soft" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tr("This page could not be shown.")}</span>
        </AppAlert>
      ) : !view ? (
        <AppSkeleton
          className="mx-auto w-full max-w-lg rounded-xl border border-border/70 bg-muted/40 p-2"
          style={{ aspectRatio: "1 / 1.414" }}
          aria-busy="true"
        />
      ) : (
        <div className="mx-auto w-full max-w-lg overflow-hidden rounded-2xl border border-border/70 bg-muted/40 p-2">
          <div
            ref={boxRef}
            className={cn(
              "relative w-full select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm",
              !skipped && !disabled && "cursor-move touch-none",
            )}
            style={{ aspectRatio: `1 / ${view.ratio}` }}
            onPointerDown={noBox ? begin("move") : undefined}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            data-testid="live-page"
            aria-busy={loading}
          >
            <AppImage
              local
              src={view.url}
              alt={tr("Page {{n}}", { n: pageNo })}
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full transition duration-200 motion-reduce:transition-none",
                loading && "opacity-40 blur-[1px]",
              )}
              draggable={false}
            />
            {showGrid && (
              <div
                className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
                data-testid="live-grid-overlay"
                aria-hidden="true"
              >
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="border border-dashed border-primary/35" />
                ))}
              </div>
            )}
            {!loading && (
              <OverlaySvg ops={ops} pageW={pageW} pageH={pageH} bold={bold} shadow={shadow} outline={outline} outlineColor={outlineColor} />
            )}
            {!loading &&
              !skipped &&
              (box ? (
                <div
                  className={cn(
                    "absolute z-[5] rounded-sm border-2 border-dashed border-primary",
                    active ? "bg-primary/10" : "bg-transparent",
                  )}
                  style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%`, cursor: "move" }}
                  onPointerDown={begin("move")}
                  data-testid="live-box"
                >
                  {angle && (
                    <span
                      data-testid="live-rotate-handle"
                      title={tr("Drag to rotate")}
                      onPointerDown={begin("rotate")}
                      className="absolute -top-5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 cursor-grab touch-none rounded-full border-2 border-background bg-primary shadow"
                    />
                  )}
                  {size && (
                    <span
                      data-testid="live-resize-handle"
                      title={tr("Drag to resize")}
                      onPointerDown={begin("size")}
                      className="absolute -bottom-2 -right-2 h-3.5 w-3.5 cursor-nwse-resize touch-none rounded-full border-2 border-background bg-primary shadow"
                    />
                  )}
                </div>
              ) : null)}
            {loading && (
              <div
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/70 backdrop-blur-[1px]"
                role="status"
              >
                <Loader2 className="h-6 w-6 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
                <span className="text-xs font-medium text-foreground">{tr("Loading page {{n}}…", { n: pageNo })}</span>
              </div>
            )}
            {skipped && !loading && (
              <span
                className="absolute inset-x-3 bottom-3 rounded-lg border border-border/60 bg-background/95 px-2.5 py-1.5 text-center text-xs text-muted-foreground shadow"
                data-testid="live-skipped-banner"
              >
                {skippedText ?? tr("Page {{n}} is outside “Pages”, so it stays unchanged.", { n: pageNo })}
              </span>
            )}
          </div>
        </div>
      )}
      <p className="text-center text-xs text-muted-foreground">
        {hint ?? tr("Drag on the page to move it. Fine-tune size and angle in the options below.")}
      </p>
    </div>
  );
}
