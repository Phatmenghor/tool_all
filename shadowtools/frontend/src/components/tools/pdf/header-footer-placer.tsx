"use client";

/* Live layout for add-headers-and-footers: the PDF page with all six header / footer texts drawn where the engine puts
 * them ({page}, {pages}, {filename} filled in), plus four dashed margin guides. Drag a guide (or focus it and use the
 * arrow keys) to set that margin; click a text to jump to its field. Same maths as the engine:
 *  header: top of the text on the top margin · footer: baseline on the bottom margin
 *  left / right: against the side margins · center: centred between the side margins. */
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { clamp, firstPageOf, usePdfPagePreview } from "@/components/tools/pdf/image-placer";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

export interface Margins { marginTop: number; marginBottom: number; marginLeft: number; marginRight: number }
export interface HeaderFooterTexts {
  headerLeft: string; headerCenter: string; headerRight: string;
  footerLeft: string; footerCenter: string; footerRight: string;
}

interface Props {
  pdf: File | null;
  /** Total pages of that PDF, for {pages}. */
  pageCount?: number;
  texts: HeaderFooterTexts;
  fontSize: number;
  color: string;
  /** Per-text size / colour; missing values use fontSize / color. */
  styles?: Partial<Record<keyof HeaderFooterTexts, { size?: number; color?: string; bold?: boolean }>>;
  /** Default weight. */
  bold?: boolean;
  pages: string;
  margins: Margins;
  disabled?: boolean;
  onChange: (m: Margins) => void;
  /** Option ids are `${idPrefix}${key}`, used to focus the field of a clicked text. */
  idPrefix?: string;
}

const MAX_MARGIN = 200;
const ASCENT_EM = 0.718;        // Helvetica ascent, as the engine measures it
const BASELINE_LIFT_EM = 0.28;  // a browser line box at line-height 1.3 puts the baseline ~0.997 em down

type Side = keyof Margins;
const stem = (name: string) => name.replace(/\.[^.]+$/, "");

export function HeaderFooterPlacer({ pdf, pageCount, texts, fontSize, color, styles = {}, bold = false, pages, margins, disabled, onChange, idPrefix = "opt-" }: Props) {
  const tr = usePdfUi();
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const drag = useRef<{ side: Side; startX: number; startY: number; start: number } | null>(null);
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

  if (!pdf) return <p className="text-xs text-muted-foreground">{tr("Add a PDF above to preview the headers and footers here.")}</p>;
  if (error) return <p className="text-xs text-destructive">{tr("This page could not be shown. You can still use the fields below.")}</p>;
  if (!page) return <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Loading page {pageNo}…</p>;

  const widthPt = page.widthPt;
  const heightPt = page.widthPt * page.ratio;
  const k = boxWidth ? boxWidth / widthPt : 0;            // screen px per PDF point
  const size = clamp(fontSize || 10, 6, 36);
  const fill = (t: string) => t.replace(/\{page\}/gi, String(pageNo)).replace(/\{pages\}/gi, String(pageCount ?? pageNo)).replace(/\{filename\}/gi, stem(pdf.name)).trim();

  const setMargin = (side: Side, v: number) => {
    const limit = side === "marginLeft" || side === "marginRight" ? Math.min(MAX_MARGIN, widthPt / 2 - 10) : Math.min(MAX_MARGIN, heightPt / 2 - 10);
    onChange({ ...margins, [side]: Math.round(clamp(v, 0, limit)) });
  };

  const onPointerDown = (side: Side) => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { side, startX: e.clientX, startY: e.clientY, start: margins[side] };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !k) return;
    const dx = (e.clientX - d.startX) / k;
    const dy = (e.clientY - d.startY) / k;
    const delta = d.side === "marginTop" ? dy : d.side === "marginBottom" ? -dy : d.side === "marginLeft" ? dx : -dx;
    setMargin(d.side, d.start + delta);
  };
  const onPointerUp = () => { drag.current = null; };
  const onKeyDown = (side: Side) => (e: React.KeyboardEvent) => {
    if (disabled) return;
    const step = e.shiftKey ? 10 : 1;
    const inward = side === "marginTop" ? "ArrowDown" : side === "marginBottom" ? "ArrowUp" : side === "marginLeft" ? "ArrowRight" : "ArrowLeft";
    const outward = { ArrowDown: "ArrowUp", ArrowUp: "ArrowDown", ArrowRight: "ArrowLeft", ArrowLeft: "ArrowRight" }[inward];
    if (e.key === inward) { e.preventDefault(); setMargin(side, margins[side] + step); }
    else if (e.key === outward) { e.preventDefault(); setMargin(side, margins[side] - step); }
  };

  const styleOf = (key: keyof HeaderFooterTexts) => {
    const sz = styles[key]?.size ? clamp(styles[key]!.size!, 6, 72) : size;
    return { sz, css: {
      fontFamily: "Helvetica, Arial, sans-serif", fontSize: `${sz * k}px`, lineHeight: 1.3, color: styles[key]?.color || color, fontWeight: (styles[key]?.bold ?? bold) ? 700 : 400,
      marginTop: `-${BASELINE_LIFT_EM}em`, paddingBottom: `${BASELINE_LIFT_EM}em`,
    } as React.CSSProperties };
  };
  // top of each row's line box, in px (a footer's baseline sits on the bottom margin, so its top depends on its size)
  const headerTop = margins.marginTop * k;
  const footerTopFor = (sz: number) => (heightPt - margins.marginBottom - ASCENT_EM * sz) * k;
  const innerLeft = margins.marginLeft * k;
  const innerRight = margins.marginRight * k;

  const slot = (key: keyof HeaderFooterTexts, row: "header" | "footer", align: "left" | "center" | "right") => {
    const txt = fill(texts[key] ?? "");
    if (!txt) return null;
    const { sz, css } = styleOf(key);
    const top = row === "header" ? headerTop : footerTopFor(sz);
    const pos: React.CSSProperties =
      align === "left" ? { left: innerLeft } :
      align === "right" ? { right: innerRight } :
      { left: innerLeft, right: innerRight, textAlign: "center" };
    return (
      <button
        key={key}
        type="button"
        tabIndex={-1}
        title={tr("Edit this text")}
        onClick={() => document.getElementById(`${idPrefix}${key}`)?.focus()}
        className="absolute cursor-text whitespace-pre rounded-sm hover:bg-primary/10 hover:outline hover:outline-1 hover:outline-primary/50"
        style={{ top, ...pos }}
        data-testid={`hf-${key}`}
      >
        <span className="block" style={css}>{txt}</span>
      </button>
    );
  };

  const guide = (side: Side) => {
    const horizontal = side === "marginTop" || side === "marginBottom";
    const pos: React.CSSProperties =
      side === "marginTop" ? { top: headerTop, left: 0, right: 0 } :
      side === "marginBottom" ? { bottom: margins.marginBottom * k, left: 0, right: 0 } :
      side === "marginLeft" ? { left: innerLeft, top: 0, bottom: 0 } :
      { right: innerRight, top: 0, bottom: 0 };
    const label = tr({ marginTop: "Top", marginBottom: "Bottom", marginLeft: "Left", marginRight: "Right" }[side]);
    return (
      <div
        key={side}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={tr("{{label}} margin: drag or use the arrow keys", { label })}
        aria-valuemin={0}
        aria-valuemax={MAX_MARGIN}
        aria-valuenow={margins[side]}
        aria-valuetext={`${label} margin ${margins[side]} pt`}
        onPointerDown={onPointerDown(side)}
        onKeyDown={onKeyDown(side)}
        className={cn(
          "group absolute z-10 flex touch-none items-center justify-center focus-visible:outline-none",
          horizontal ? "-my-1.5 h-3 cursor-ns-resize" : "-mx-1.5 w-3 cursor-ew-resize",
          disabled && "cursor-not-allowed",
        )}
        style={pos}
        data-testid={`hf-guide-${side}`}
      >
        <span className={cn("border-primary/60 group-hover:border-primary group-focus-visible:border-primary", horizontal ? "w-full border-t border-dashed" : "h-full border-l border-dashed")} />
        <span className={cn("pointer-events-none absolute rounded bg-primary px-1 py-px text-[9px] font-semibold leading-none text-primary-foreground opacity-80 group-hover:opacity-100",
          side === "marginTop" ? "bottom-full left-1/4 mb-px" : side === "marginBottom" ? "left-1/4 top-full mt-px" : side === "marginLeft" ? "left-1.5 top-1/2 -translate-y-1/2" : "right-1.5 top-1/2 -translate-y-1/2")}>
          {label} {margins[side]}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-2" data-testid="header-footer-placer">
      <div className="mx-auto w-full max-w-sm md:mx-0">
        <div ref={boxRef} className="relative w-full select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm"
          style={{ aspectRatio: `1 / ${page.ratio}` }} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.url} alt={tr("Page {{n}}", { n: pageNo })} className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
          {k > 0 && (
            <>
              {slot("headerLeft", "header", "left")}
              {slot("headerCenter", "header", "center")}
              {slot("headerRight", "header", "right")}
              {slot("footerLeft", "footer", "left")}
              {slot("footerCenter", "footer", "center")}
              {slot("footerRight", "footer", "right")}
              {(["marginTop", "marginBottom", "marginLeft", "marginRight"] as Side[]).map(guide)}
            </>
          )}
        </div>
      </div>
      <p className="max-w-sm text-center text-[11px] text-muted-foreground md:text-left">
        Page {pageNo} · updates as you type · drag a dashed line to change that margin.
      </p>
    </div>
  );
}
