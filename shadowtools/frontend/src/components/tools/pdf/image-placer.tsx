"use client";

/* Visual placement for add-images-to-pdf: the chosen PDF page is drawn as a picture and the stamp image sits on it.
 * Drag the image to move it, drag its corner to resize, or use the arrow keys. Positions are the same percentages the
 * renderer uses (left / top / width of the page), so what you see is where the image lands on every selected page. */
import { Loader2, Move } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { renderPdfPagesToImages, roundImageCorners } from "@/tools/pdf/pdf-shared";
import { cn } from "@/lib/utils";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

export interface Placement { xPercent: number; yPercent: number; widthPercent: number }

interface Props {
  pdf: File | null;
  image: File | null;
  /** The "Pages" option, e.g. "1" or "2-4" (blank = all); the first page in it is previewed. */
  pages: string;
  /** Rounded corners, % of the image's shorter side (0–50). */
  radiusPercent?: number;
  placement: Placement;
  opacity: number;
  disabled?: boolean;
  /** True while the user has not positioned the image: it is then placed at the bottom right of the page. */
  autoPlace?: boolean;
  onChange: (p: Placement) => void;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v);

export const PRESETS: { label: string; x: (w: number) => number; y: (h: number) => number }[] = [
  { label: "Top left", x: () => 5, y: () => 5 },
  { label: "Top right", x: (w) => 95 - w, y: () => 5 },
  { label: "Center", x: (w) => (100 - w) / 2, y: (h) => (100 - h) / 2 },
  { label: "Bottom left", x: () => 5, y: (h) => 95 - h },
  { label: "Bottom right", x: (w) => 95 - w, y: (h) => 95 - h },
];

/** First page number in a "Pages" value ("2-4" -> 2, blank -> 1). */
export const firstPageOf = (pages: string) => Math.max(1, Number((pages.match(/\d+/) ?? ["1"])[0]) || 1);

export interface PagePreview { url: string; /** height / width */ ratio: number; /** page width in PDF points */ widthPt: number }

/** Renders one PDF page as a picture for the placers (96 dpi is plenty for an on-screen preview). */
export function usePdfPagePreview(pdf: File | null, pageNo: number): { page: PagePreview | null; error: boolean } {
  const [page, setPage] = useState<PagePreview | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!pdf) { setPage(null); return; }
    let cancelled = false;
    let url: string | null = null;
    setError(false);
    setPage(null);
    renderPdfPagesToImages(pdf, "preview", { pages: String(pageNo), dpi: 96, format: "png" })
      .then(([r]) => {
        if (cancelled || !r) return;
        url = URL.createObjectURL(r.blob);
        setPage({ url, ratio: r.height / Math.max(1, r.width), widthPt: (r.width * 72) / 96 });
      })
      .catch(() => !cancelled && setError(true));
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [pdf, pageNo]);
  return { page, error };
}

export function ImagePlacer({ pdf, image, pages, placement, opacity, radiusPercent = 0, disabled, autoPlace = false, onChange }: Props) {
  const tr = usePdfUi();
  const boxRef = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<{ url: string; ratio: number } | null>(null);
  const drag = useRef<{ mode: "move" | "resize"; startX: number; startY: number; start: Placement } | null>(null);
  const pageNo = firstPageOf(pages);
  const { page, error: pageError } = usePdfPagePreview(pdf, pageNo);


  // read the stamp image size (its height follows its width)
  // the preview uses the exact rounded image the PDF will get
  const radius = Math.max(0, Math.min(50, Number(radiusPercent) || 0));
  useEffect(() => {
    if (!image) { setImg(null); return; }
    let cancelled = false;
    let url: string | null = null;
    const timer = window.setTimeout(() => {
      roundImageCorners(image, radius)
        .catch(() => image)
        .then((blob) => {
          if (cancelled) return;
          url = URL.createObjectURL(blob);
          const el = new Image();
          el.onload = () => !cancelled && setImg({ url: url!, ratio: el.naturalHeight / Math.max(1, el.naturalWidth) });
          el.onerror = () => !cancelled && setImg(null);
          el.src = url;
        });
    }, 120);
    return () => { cancelled = true; window.clearTimeout(timer); if (url) URL.revokeObjectURL(url); };
  }, [image, radius]);

  // default spot: bottom right, worked out from the real image and page shapes
  useEffect(() => {
    if (!autoPlace || !img || !page) return;
    const w = clamp(placement.widthPercent, 5, 100);
    const h = w * img.ratio / page.ratio;
    onChange({ widthPercent: Math.round(w), xPercent: Math.round(Math.max(0, 95 - w)), yPercent: Math.round(Math.max(0, 95 - h)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlace, img, page]);

  if (!pdf) return <p className="text-xs text-muted-foreground">{tr("Add a PDF above to place the image on its page.")}</p>;
  if (pageError) return <p className="text-xs text-destructive">{tr("This page could not be shown. You can still use the number fields below.")}</p>;
  if (!page) return <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Loading page {pageNo}…</p>;

  // image height as % of the page height
  const heightPct = img ? placement.widthPercent * img.ratio / page.ratio : 0;
  const fit = (p: Placement): Placement => {
    const w = clamp(p.widthPercent, 5, 100);
    const h = img ? w * img.ratio / page.ratio : 0;
    return { widthPercent: round(w), xPercent: round(clamp(p.xPercent, 0, 100 - w)), yPercent: round(clamp(p.yPercent, 0, Math.max(0, 100 - h))) };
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
    onChange(fit(d.mode === "move"
      ? { ...d.start, xPercent: d.start.xPercent + dx, yPercent: d.start.yPercent + dy }
      : { ...d.start, widthPercent: Math.min(d.start.widthPercent + dx, 100 - d.start.xPercent) }));
  };
  const onPointerUp = () => { drag.current = null; };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = moves[e.key];
    if (!m || disabled) return;
    e.preventDefault();
    onChange(fit({ ...placement, xPercent: placement.xPercent + m[0], yPercent: placement.yPercent + m[1] }));
  };

  return (
    <div className="space-y-2.5" data-testid="image-placer">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("Quick positions")}>
        {PRESETS.map((p) => (
          <button key={tr(p.label)} type="button" disabled={disabled || !img}
            className="rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs font-medium transition hover:border-primary/60 hover:text-primary disabled:opacity-50"
            onClick={() => onChange(fit({ ...placement, xPercent: p.x(placement.widthPercent), yPercent: p.y(heightPct) }))}>
            {tr(p.label)}
          </button>
        ))}
      </div>
      <div className="mx-auto w-full max-w-md">
        <div ref={boxRef} className="relative w-full select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm"
          style={{ aspectRatio: `1 / ${page.ratio}` }} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.url} alt={tr("Page {{n}}", { n: pageNo })} className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
          {img ? (
            <div
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={tr("Image position: drag to move, arrow keys to nudge")}
              aria-valuetext={`${placement.xPercent}% from left, ${placement.yPercent}% from top, ${placement.widthPercent}% wide`}
              className={cn("absolute cursor-move touch-none outline-2 outline-offset-1 outline-primary ring-2 ring-primary/70 focus-visible:outline", disabled && "cursor-not-allowed")}
              style={{ left: `${placement.xPercent}%`, top: `${placement.yPercent}%`, width: `${placement.widthPercent}%`, height: `${heightPct}%` }}
              onPointerDown={onPointerDown("move")}
              onKeyDown={onKeyDown}
              data-testid="image-placer-stamp"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="" className="pointer-events-none h-full w-full" style={{ opacity }} draggable={false} />
              <span className="pointer-events-none absolute left-1 top-1 rounded bg-primary p-0.5 text-primary-foreground" aria-hidden="true"><Move className="h-3 w-3" /></span>
              <span
                className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-primary shadow"
                onPointerDown={onPointerDown("resize")}
                aria-hidden="true"
                data-testid="image-placer-resize"
              />
            </div>
          ) : (
            <p className="absolute inset-x-3 bottom-3 rounded-md bg-background/90 px-2 py-1.5 text-center text-xs text-muted-foreground shadow">{tr("Choose the image above to place it here.")}</p>
          )}
        </div>
      </div>
      <p className="text-center text-[11px] text-muted-foreground">
        Page {pageNo} preview · drag to move · drag the corner dot to resize · arrow keys nudge (Shift = 5%). The same spot is used on every selected page.
      </p>
    </div>
  );
}
