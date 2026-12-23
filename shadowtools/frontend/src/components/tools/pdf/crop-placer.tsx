"use client";

/* Live crop preview for crop-pdf: the page with the part that will be cut off dimmed, and the kept area outlined.
 * Drag an edge (or focus it and use the arrow keys) to trim that side; the kept size is shown in pt and mm.
 * Same maths as the engine: each value is how many points are trimmed from that side. */
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { clamp, firstPageOf, usePdfPagePreview } from "@/components/tools/pdf/image-placer";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

export interface CropTrim { top: number; right: number; bottom: number; left: number }

interface Props {
  pdf: File | null;
  pages: string;
  trim: CropTrim;
  disabled?: boolean;
  onChange: (t: CropTrim) => void;
}

type Side = keyof CropTrim;
const SIDES: Side[] = ["top", "right", "bottom", "left"];
const MIN_KEEP = 20;                       // the engine never keeps less than 20 pt
const mm = (pt: number) => Math.round(pt * 25.4 / 72);

export function CropPlacer({ pdf, pages, trim, disabled, onChange }: Props) {
  const tr = usePdfUi();
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const drag = useRef<{ side: Side; x: number; y: number; start: number } | null>(null);
  const pageNo = firstPageOf(pages);
  const { page, error } = usePdfPagePreview(pdf, pageNo);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    ro.observe(el);
    setBoxWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [page]);

  if (!pdf) return <p className="text-xs text-muted-foreground">{tr("Add a PDF above to see what will be kept.")}</p>;
  if (error) return <p className="text-xs text-destructive">{tr("This page could not be shown. You can still use the fields.")}</p>;
  if (!page) return <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Loading page {pageNo}…</p>;

  const W = page.widthPt;
  const H = page.widthPt * page.ratio;
  const k = boxWidth ? boxWidth / W : 0;
  const keptW = Math.max(MIN_KEEP, W - trim.left - trim.right);
  const keptH = Math.max(MIN_KEEP, H - trim.top - trim.bottom);

  const setSide = (side: Side, v: number) => {
    const opposite = { top: "bottom", bottom: "top", left: "right", right: "left" }[side] as Side;
    const span = side === "top" || side === "bottom" ? H : W;
    onChange({ ...trim, [side]: Math.round(clamp(v, 0, span - trim[opposite] - MIN_KEEP)) });
  };

  const onPointerDown = (side: Side) => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { side, x: e.clientX, y: e.clientY, start: trim[side] };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !k) return;
    const dx = (e.clientX - d.x) / k, dy = (e.clientY - d.y) / k;
    setSide(d.side, d.start + (d.side === "top" ? dy : d.side === "bottom" ? -dy : d.side === "left" ? dx : -dx));
  };
  const onPointerUp = () => { drag.current = null; };
  const onKeyDown = (side: Side) => (e: React.KeyboardEvent) => {
    if (disabled) return;
    const step = e.shiftKey ? 10 : 1;
    const inward = { top: "ArrowDown", bottom: "ArrowUp", left: "ArrowRight", right: "ArrowLeft" }[side];
    const outward = { top: "ArrowUp", bottom: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[side];
    if (e.key === inward) { e.preventDefault(); setSide(side, trim[side] + step); }
    else if (e.key === outward) { e.preventDefault(); setSide(side, trim[side] - step); }
  };

  // kept rectangle in px
  const box = { top: trim.top * k, left: trim.left * k, width: keptW * k, height: keptH * k };
  const label = { top: tr("Top"), right: tr("Right"), bottom: tr("Bottom"), left: tr("Left") };

  const handle = (side: Side) => {
    const horizontal = side === "top" || side === "bottom";
    const pos: React.CSSProperties =
      side === "top" ? { top: box.top, left: box.left, width: box.width } :
      side === "bottom" ? { top: box.top + box.height, left: box.left, width: box.width } :
      side === "left" ? { left: box.left, top: box.top, height: box.height } :
      { left: box.left + box.width, top: box.top, height: box.height };
    return (
      <div
        key={side}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={tr("{{label}} trim: drag or use the arrow keys", { label: label[side] })}
        aria-valuemin={0}
        aria-valuenow={trim[side]}
        aria-valuetext={`${label[side]} trim ${trim[side]} pt`}
        onPointerDown={onPointerDown(side)}
        onKeyDown={onKeyDown(side)}
        className={cn("group absolute z-10 flex touch-none items-center justify-center focus-visible:outline-none",
          horizontal ? "-translate-y-1/2 h-4 cursor-ns-resize" : "-translate-x-1/2 w-4 cursor-ew-resize",
          disabled && "cursor-not-allowed")}
        style={pos}
        data-testid={`crop-edge-${side}`}
      >
        <span className={cn("rounded-full bg-primary shadow ring-2 ring-white transition group-hover:scale-110 group-focus-visible:ring-primary/40",
          horizontal ? "h-1.5 w-8" : "h-8 w-1.5")} />
      </div>
    );
  };

  return (
    <div className="space-y-2" data-testid="crop-placer">
      <div className="mx-auto w-full max-w-sm md:mx-0">
        <div ref={boxRef} className="relative w-full select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm"
          style={{ aspectRatio: `1 / ${page.ratio}` }} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.url} alt={tr("Page {{n}}", { n: pageNo })} className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
          {k > 0 && (
            <>
              {/* kept area: a huge shadow dims everything outside it */}
              <div className="pointer-events-none absolute rounded-[2px] outline outline-2 outline-primary"
                style={{ ...box, boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.55)" }} data-testid="crop-kept" />
              {SIDES.map(handle)}
            </>
          )}
        </div>
      </div>
      <p className="max-w-sm text-center text-[11px] text-muted-foreground md:text-left">
        Page {pageNo} · keeps <span className="font-medium text-foreground tabular-nums">{Math.round(keptW)} × {Math.round(keptH)} pt</span>{" "}
        ({mm(keptW)} × {mm(keptH)} mm) · drag an edge to trim that side.
      </p>
    </div>
  );
}
