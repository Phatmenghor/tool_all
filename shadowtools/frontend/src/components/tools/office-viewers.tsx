"use client";

/**
 * App-like previews for Office files inside the file preview modal:
 *  - SpreadsheetViewer: an Excel-style grid (column letters, row numbers, gridlines, cell styles, merged cells,
 *    a name box + value bar for the selected cell, sheet tabs at the bottom).
 *  - SlideViewer: a PowerPoint-style slide show (thumbnail rail, big slide, previous / next, arrow keys).
 *  - PageViewer: a Word-style page view (white pages on a grey desk, page counter).
 * Slides and pages are images of the real pages (drawn in the browser).
 * The grid and desk use fixed light colours, like the real apps, in both site themes.
 */
import { AppImage } from "@/components/custom/app-image";
import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  AppButton,
  AppTable,
  AppTableBody,
  AppTableCell,
  AppTableHead,
  AppTableHeaderCell,
  AppTableRow,
  AppToggleButton,
} from "@/components/custom";
import { cn } from "@/lib/utils";
import type { CellPreview, SheetPreview } from "@/tools/office/office-preview";
import { useOptionalI18n } from "@/context/i18n-provider";

/** One rendered page or slide image. */
export interface PageImage {
  url: string;
  width: number;
  height: number;
}

// ─────────────────────────────── Excel ───────────────────────────────

/** Spreadsheet column letter for a zero-based index (0 = A). */
export function columnLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function cellStyle(c: CellPreview | undefined): React.CSSProperties {
  if (!c) return {};
  const deco = [c.underline && "underline", c.strike && "line-through"].filter(Boolean).join(" ");
  return {
    fontWeight: c.bold ? 700 : undefined,
    fontStyle: c.italic ? "italic" : undefined,
    textDecoration: deco || undefined,
    color: c.color,
    background: c.bg,
    textAlign: c.align ?? (c.numeric ? "right" : "left"),
    whiteSpace: c.wrap ? "pre-wrap" : "pre",
  };
}

const MIN_COLS = 12;
const MIN_ROWS = 30;

/** Sheet tabs plus a scrollable cell grid. */
export function SpreadsheetViewer({ sheets }: { sheets: SheetPreview[] }) {
  const { t } = useOptionalI18n();
  const [sheetIndex, setSheetIndex] = React.useState(0);
  const [sel, setSel] = React.useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const sheet = sheets[sheetIndex];

  // merged ranges: the top-left cell spans, the others are not drawn
  const { spans, hidden } = React.useMemo(() => {
    const spans = new Map<string, { rowSpan: number; colSpan: number }>();
    const hidden = new Set<string>();
    for (const m of sheet?.merges ?? []) {
      spans.set(`${m.row}:${m.col}`, { rowSpan: m.rowSpan, colSpan: m.colSpan });
      for (let r = m.row; r < m.row + m.rowSpan; r++)
        for (let c = m.col; c < m.col + m.colSpan; c++) if (r !== m.row || c !== m.col) hidden.add(`${r}:${c}`);
    }
    return { spans, hidden };
  }, [sheet]);

  if (!sheet) {
    return (
      <p className="rounded-xl border border-border/60 bg-background p-6 text-center text-sm text-muted-foreground">
        {t("toolUi.noSheets")}
      </p>
    );
  }
  // like Excel, the empty grid continues past the data (display only)
  const cols = Math.max(sheet.colWidths.length, MIN_COLS);
  const rowCount = Math.max(sheet.cells.length, MIN_ROWS);
  const widths = Array.from({ length: cols }, (_, c) => sheet.colWidths[c] ?? 64);
  const selected = sheet.rows[sel.r]?.[sel.c] ?? "";

  return (
    <div
      className="flex h-full min-h-[60dvh] flex-col overflow-hidden rounded-xl border border-[#d4d4d4] bg-white text-[#1f1f1f]"
      data-testid="preview-sheets"
    >
      {/* name box + value bar, as above Excel's grid */}
      <div className="flex items-center gap-2 border-b border-[#d4d4d4] bg-[#f8f8f8] px-2 py-1.5 text-xs">
        <span
          className="w-14 shrink-0 rounded border border-[#d4d4d4] bg-white px-1.5 py-0.5 text-center font-medium tabular-nums"
          data-testid="name-box"
        >
          {columnLetter(sel.c)}
          {sel.r + 1}
        </span>
        <span className="italic text-[#7a7a7a]">fx</span>
        <span
          className="min-w-0 flex-1 truncate rounded border border-[#d4d4d4] bg-white px-2 py-0.5"
          title={selected}
          data-testid="value-bar"
        >
          {selected}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <AppTable
          className="border-separate border-spacing-0 text-[13px] leading-5"
          style={{ tableLayout: "fixed", width: 44 + widths.reduce((a, b) => a + b, 0) }}
        >
          <colgroup>
            <col style={{ width: 44 }} />
            {widths.map((w, c) => (
              <col key={c} style={{ width: w }} />
            ))}
          </colgroup>
          <AppTableHead>
            <AppTableRow>
              <AppTableHeaderCell className="sticky left-0 top-0 z-30 border-b border-r border-[#c8c8c8] bg-[#efefef]" />
              {Array.from({ length: cols }, (_, c) => (
                <AppTableHeaderCell
                  key={c}
                  className={cn(
                    "sticky top-0 z-20 border-b border-r border-[#c8c8c8] bg-[#efefef] px-1 py-0.5 text-center text-xs font-normal text-[#555]",
                    c === sel.c && "bg-[#d3e3d9] font-semibold text-[#185c37]",
                  )}
                >
                  {columnLetter(c)}
                </AppTableHeaderCell>
              ))}
            </AppTableRow>
          </AppTableHead>
          <AppTableBody>
            {Array.from({ length: rowCount }, (_, r) => sheet.cells[r] ?? []).map((row, r) => (
              <AppTableRow key={r} className="h-[22px]">
                <AppTableHeaderCell
                  className={cn(
                    "sticky left-0 z-10 border-b border-r border-[#c8c8c8] bg-[#efefef] px-1 text-center text-xs font-normal tabular-nums text-[#555]",
                    r === sel.r && "bg-[#d3e3d9] font-semibold text-[#185c37]",
                  )}
                >
                  {r + 1}
                </AppTableHeaderCell>
                {Array.from({ length: cols }, (_, c) => {
                  const key = `${r}:${c}`;
                  if (hidden.has(key)) return null;
                  const span = spans.get(key);
                  const cell = row[c];
                  const isSel = sel.r === r && sel.c === c;
                  return (
                    <AppTableCell
                      key={c}
                      rowSpan={span?.rowSpan}
                      colSpan={span?.colSpan}
                      onClick={() => setSel({ r, c })}
                      title={cell?.text || undefined}
                      className={cn(
                        "cursor-cell overflow-hidden text-ellipsis border-b border-r border-[#e1e1e1] px-1.5 py-0 align-bottom",
                        isSel && "outline outline-2 -outline-offset-1 outline-[#107c41]",
                      )}
                      style={cellStyle(cell)}
                    >
                      {cell?.text}
                    </AppTableCell>
                  );
                })}
              </AppTableRow>
            ))}
          </AppTableBody>
        </AppTable>
      </div>

      {(sheet.truncatedRows || sheet.truncatedCols) && (
        <p className="border-t border-[#d4d4d4] bg-[#fffbe6] px-3 py-1 text-[11px] text-[#6b5900]">
          {t("toolAssist.sheetTruncated", { rows: sheet.rows.length, cols: sheet.colWidths.length })}
        </p>
      )}

      {/* sheet tabs, as at the bottom of Excel */}
      <div
        className="flex items-end gap-0.5 overflow-x-auto border-t border-[#d4d4d4] bg-[#f3f3f3] px-2 pt-1"
        role="tablist"
        aria-label={t("toolUi.sheets")}
      >
        {sheets.map((sh, i) => (
          <AppToggleButton
            key={sh.name + i}
            active={i === sheetIndex}
            role="tab"
            onClick={() => {
              setSheetIndex(i);
              setSel({ r: 0, c: 0 });
            }}
            className={cn(
              "shrink-0 rounded-t-md px-3 py-1 text-xs",
              i === sheetIndex
                ? "border-b-2 border-[#107c41] bg-white font-semibold text-[#107c41] shadow-sm"
                : "text-[#444] hover:bg-[#e6e6e6]",
            )}
          >
            {sh.name}
          </AppToggleButton>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────── PowerPoint ───────────────────────────────

/** Slide viewer with previous / next controls. */
export function SlideViewer({ slides, title }: { slides: PageImage[]; title: string }) {
  const { t } = useOptionalI18n();
  const [index, setIndex] = React.useState(0);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const thumbRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const go = React.useCallback((i: number) => setIndex(Math.max(0, Math.min(slides.length - 1, i))), [slides.length]);

  React.useEffect(() => {
    thumbRefs.current[index]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);

  if (slides.length === 0) {
    return (
      <p className="rounded-xl border border-border/60 bg-background p-6 text-center text-sm text-muted-foreground">
        {t("toolUi.noSlides")}
      </p>
    );
  }
  const slide = slides[index];

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown") {
          e.preventDefault();
          go(index + 1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") {
          e.preventDefault();
          go(index - 1);
        }
      }}
      className="flex h-full min-h-[60dvh] flex-col overflow-hidden rounded-xl border border-[#cfcfcf] bg-[#e9e9e9] outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-row"
      data-testid="preview-deck"
      aria-label={`${title}: slide ${index + 1} of ${slides.length}`}
    >
      {/* thumbnail rail (left on desktop, bottom strip on phones) */}
      <div className="order-2 flex shrink-0 gap-2 overflow-auto border-t border-[#cfcfcf] bg-[#f3f3f3] p-2 sm:order-1 sm:w-44 sm:flex-col sm:border-r sm:border-t-0">
        {slides.map((s, i) => (
          <AppButton
            bare
            key={s.url}
            ref={(el) => {
              thumbRefs.current[i] = el;
            }}
            onClick={() => go(i)}
            aria-label={t("filePreview.slideN", { n: i + 1 })}
            aria-current={i === index}
            className="flex shrink-0 items-start gap-1.5 text-left"
          >
            <span
              className={cn("w-4 pt-0.5 text-right text-[11px] tabular-nums", i === index ? "font-semibold text-[#c43e1c]" : "text-[#666]")}
            >
              {i + 1}
            </span>
            <AppImage
              local
              src={s.url}
              alt=""
              className={cn(
                "w-24 rounded-sm border bg-white sm:w-32",
                i === index ? "border-2 border-[#c43e1c]" : "border-[#cfcfcf] hover:border-[#999]",
              )}
            />
          </AppButton>
        ))}
      </div>

      {/* current slide */}
      <div className="order-1 flex min-h-0 min-w-0 flex-1 flex-col sm:order-2">
        <div className="flex min-h-0 flex-1 items-center justify-center p-3 sm:p-6">
          <AppImage
            local
            src={slide.url}
            alt={t("filePreview.slideN", { n: index + 1 })}
            className="max-h-[62dvh] w-auto max-w-full bg-white shadow-[0_2px_12px_rgba(0,0,0,0.18)]"
            style={{ aspectRatio: `${slide.width} / ${slide.height}` }}
          />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-[#cfcfcf] bg-[#f3f3f3] px-3 py-1.5 text-xs text-[#444]">
          <span className="tabular-nums" data-testid="slide-counter">
            {t("toolAssist.slideOf", { n: index + 1, total: slides.length })}
          </span>
          <div className="flex items-center gap-1">
            <AppButton
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-[#444]"
              onClick={() => go(index - 1)}
              disabled={index === 0}
              aria-label={t("toolUi.prevSlide")}
            >
              <ChevronLeft className="h-4 w-4" />
            </AppButton>
            <AppButton
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-[#444]"
              onClick={() => go(index + 1)}
              disabled={index === slides.length - 1}
              aria-label={t("toolUi.nextSlide")}
            >
              <ChevronRight className="h-4 w-4" />
            </AppButton>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────── Word ───────────────────────────────

/** Scrollable viewer for rendered pages. */
export function PageViewer({ pages, title }: { pages: PageImage[]; title: string }) {
  const { t } = useOptionalI18n();
  const [current, setCurrent] = React.useState(1);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  // page counter follows scrolling, like Word's status bar
  const onScroll = () => {
    const box = scrollRef.current;
    if (!box) return;
    const mid = box.scrollTop + box.clientHeight / 3;
    const imgs = Array.from(box.querySelectorAll<HTMLElement>("[data-page]"));
    let n = 1;
    for (const el of imgs) if (el.offsetTop <= mid) n = Number(el.dataset.page);
    setCurrent(n);
  };

  return (
    <div
      className="flex h-full min-h-[60dvh] flex-col overflow-hidden rounded-xl border border-[#cfcfcf] bg-[#e6e6e6]"
      data-testid="preview-pages"
    >
      <div ref={scrollRef} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-auto px-3 py-5 sm:px-8">
        <div className="mx-auto flex max-w-[820px] flex-col items-center gap-5">
          {pages.map((p, i) => (
            <AppImage
              local
              key={p.url}
              data-page={i + 1}
              src={p.url}
              alt={`${title} page ${i + 1}`}
              className="w-full bg-white shadow-[0_1px_6px_rgba(0,0,0,0.2)]"
              style={{ aspectRatio: `${p.width} / ${p.height}` }}
              loading={i < 3 ? "eager" : "lazy"}
            />
          ))}
        </div>
      </div>
      <div className="border-t border-[#cfcfcf] bg-[#f3f3f3] px-3 py-1.5 text-xs tabular-nums text-[#444]" data-testid="page-counter">
        {t("filePreview.pageOf", { n: current, total: pages.length })}
      </div>
    </div>
  );
}
