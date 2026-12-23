"use client";

/* Page chooser shared by PDF page tools: plain numbered buttons (no thumbnails), quick buttons, a range box and a multi-PDF selector. */
import { ArrowDownUp, Ban, FlipHorizontal2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppButton, AppInput } from "@/components/custom";
import { parsePageSelection } from "@/tools/pdf/pdf-shared";
import { cn } from "@/lib/utils";
import { PdfFileSwitcher } from "./pdf-file-switcher";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

export interface PagePickerFileItem {
  id: string;
  name: string;
  file: File;
  pageCount: number;
}

export interface PagePickerProps {
  file: File | null;
  pageCount: number;
  items?: PagePickerFileItem[];
  mode: "select" | "order";
  value: string;
  onChange: (v: string) => void;
  /** Word used in the hint, e.g. "remove", "extract", "rotate", "convert". */
  verb?: string;
  /** Blank selection means every page (Rotate / Convert). */
  blankMeansAll?: boolean;
  fileCount?: number;
  disabled?: boolean;
  /** Select every page as soon as a PDF is added (not for tools that destroy the selection, like Delete). */
  autoSelectAll?: boolean;
}

/** [1,2,3,5] -> "1-3, 5" */
export function pagesToSpec(pages: number[]): string {
  const s = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? (j === i + 1 ? `${s[i]}, ${s[j]}` : `${s[i]}-${s[j]}`) : `${s[i]}`);
    i = j + 1;
  }
  return out.join(", ");
}

/** Page numbers drawn at first; the rest appear on request so a 500-page PDF stays light. */
const PAGE_STEP = 60;

export function PagePicker({
  file,
  pageCount,
  items,
  mode,
  value,
  onChange,
  verb = "choose",
  blankMeansAll,
  fileCount = 1,
  disabled,
  autoSelectAll,
}: PagePickerProps) {
  const tr = usePdfUi();
  const pdfItems = useMemo<PagePickerFileItem[]>(() => {
    if (items && items.length > 0) return items;
    if (file) return [{ id: "0", name: file.name, file, pageCount }];
    return [];
  }, [items, file, pageCount]);

  const [pdfIdx, setPdfIdx] = useState(0);
  const safeIdx = Math.min(pdfIdx, Math.max(0, pdfItems.length - 1));
  const activeItem = pdfItems[safeIdx] ?? null;
  const activeFile = activeItem?.file ?? null;
  const activePageCount = activeItem?.pageCount ?? 0;
  const displayFileCount = Math.max(fileCount, pdfItems.length);

  const [text, setText] = useState(value);
  const [limit, setLimit] = useState(PAGE_STEP);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  useEffect(() => {
    setText(value);
  }, [value]);

  const selected = useMemo(
    () => new Set(mode === "select" && value.trim() ? safeParse(value, activePageCount).map((i) => i + 1) : []),
    [mode, value, activePageCount],
  );
  const order = useMemo(() => {
    const ident = Array.from({ length: activePageCount }, (_, i) => i + 1);
    if (mode !== "order" || !value.trim()) return ident;
    const o = safeParse(value, activePageCount).map((i) => i + 1);
    return o.length === activePageCount ? o : ident;
  }, [mode, value, activePageCount]);

  // An untouched order means "keep as is", so write it out instead of leaving blank = reverse.
  useEffect(() => {
    if (mode === "order" && activeFile && activePageCount > 0 && !value.trim()) onChange(order.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activeFile, activePageCount]);

  // Pick every page up front; the user then unticks what they do not want.
  useEffect(() => {
    if (mode === "select" && autoSelectAll && activeFile && activePageCount > 0 && !value.trim()) {
      onChange(pagesToSpec(Array.from({ length: activePageCount }, (_, i) => i + 1)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, autoSelectAll, activeFile, activePageCount]);

  if (!activeFile) return <p className="text-xs text-muted-foreground">{tr("Add a PDF above to pick its pages here.")}</p>;

  const all = Array.from({ length: activePageCount }, (_, i) => i + 1);
  const setSel = (p: number[]) => onChange(pagesToSpec(p));
  const toggle = (n: number) => {
    const s = new Set(selected);
    if (s.has(n)) s.delete(n);
    else s.add(n);
    setSel([...s]);
  };
  const tool = (label: string, icon: React.ReactNode, fn: () => void) => (
    <AppButton key={label} type="button" size="sm" variant="ghost" disabled={disabled} aria-label={tr(label)} title={tr(label)} onClick={fn} className="gap-1.5">
      {icon}
      <span className="hidden sm:inline">{tr(label)}</span>
    </AppButton>
  );
  const move = (from: number, to: number) => {
    if (from === to) return;
    const o = [...order];
    const [x] = o.splice(from, 1);
    o.splice(to, 0, x);
    onChange(o.join(", "));
  };
  const commitText = () => {
    if (mode === "order") {
      const o = safeParse(text, activePageCount);
      if (o.length === activePageCount) onChange(o.map((i) => i + 1).join(", "));
      else setText(value);
    } else {
      onChange(text.trim());
    }
  };

  const listSource = mode === "select" ? all : order;
  const summary = mode === "select"
    ? selected.size === 0
      ? blankMeansAll ? (tr.kh ? tr("No page picked, so every page will be {{verb}}d.", { verb: tr(`verb:${verb}`) }) : `No page picked, so every page will be ${verb}d.`) : tr("Tap the pages you want to {{verb}}.", { verb: tr(`verb:${verb}`) })
      : tr.kh ? tr("{{n}} of {{total}} pages to {{verb}}", { n: selected.size, total: activePageCount, verb: tr(`verb:${verb}`) }) : `${selected.size} of ${activePageCount} page${activePageCount === 1 ? "" : "s"} to ${verb}`
    : tr("Drag a page to a new spot.");

  return (
    <div className="space-y-3" data-testid="page-picker">
      <PdfFileSwitcher
        items={pdfItems}
        index={safeIdx}
        onIndexChange={(i) => { setPdfIdx(i); setLimit(PAGE_STEP); }}
      />

      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/30 p-1.5">
        {mode === "select" ? (
          <>
            {tool("None", <Ban className="h-4 w-4" />, () => setSel([]))}
            {tool("Odd", <span className="text-xs font-bold">1·3</span>, () => setSel(all.filter((n) => n % 2 === 1)))}
            {tool("Even", <span className="text-xs font-bold">2·4</span>, () => setSel(all.filter((n) => n % 2 === 0)))}
            {tool("Invert", <FlipHorizontal2 className="h-4 w-4" />, () => setSel(all.filter((n) => !selected.has(n))))}
          </>
        ) : (
          <>
            {tool("Reverse", <ArrowDownUp className="h-4 w-4" />, () => onChange([...order].reverse().join(", ")))}
            {tool("Reset", <RotateCcw className="h-4 w-4" />, () => onChange(all.join(", ")))}
          </>
        )}
        <AppInput
          value={text}
          disabled={disabled}
          aria-label={mode === "order" ? "Page order" : "Pages"}
          data-testid="page-picker-text"
          placeholder={mode === "order" ? "4, 2, 1, 3" : "e.g. 1-3, 5, last"}
          onChange={(e) => setText(e.target.value)}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="ml-auto h-8 w-full rounded-lg text-xs sm:w-52"
        />
      </div>

      <div role={mode === "select" ? "group" : "list"} aria-label={tr("Pages")} className="flex flex-wrap gap-2">
        {listSource.slice(0, limit).map((n, idx) => {
          const on = selected.has(n);
          return mode === "select" ? (
            <button
              key={n}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              aria-label={tr("Page {{n}}", { n })}
              data-testid={`pick-page-${n}`}
              onClick={() => toggle(n)}
              className={cn(
                "h-9 min-w-9 rounded-lg border px-2.5 text-sm font-medium tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-60",
                on ? "border-primary bg-primary text-primary-foreground" : "border-border/70 bg-muted/30 text-foreground hover:border-primary/50",
              )}
            >
              {n}
            </button>
          ) : (
            <div
              key={n}
              role="listitem"
              draggable={!disabled}
              data-testid={`order-page-${idx}`}
              onDragStart={(e) => {
                setDragFrom(idx);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(idx);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null) move(dragFrom, idx);
                setDragFrom(null);
                setDragOver(null);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
              className={cn(
                "h-9 cursor-grab rounded-lg border px-2.5 text-sm font-medium tabular-nums leading-9 transition active:cursor-grabbing",
                dragOver === idx && dragFrom !== idx ? "border-primary bg-primary/10" : "border-border/70 bg-muted/30",
                dragFrom === idx && "opacity-40",
              )}
            >
              {n}
              <span className="text-muted-foreground"> → {idx + 1}</span>
            </div>
          );
        })}
        {listSource.length > limit && (
          <button type="button" data-testid="page-picker-more" onClick={() => setLimit((l) => l + PAGE_STEP)} className="h-9 rounded-lg border border-dashed border-border px-3 text-sm text-muted-foreground hover:text-foreground">
            {listSource.length - limit} more… Show more
          </button>
        )}
      </div>

      <p className="truncate text-xs text-muted-foreground" aria-live="polite">
        {summary}{displayFileCount > 1 ? ` · Applies to all ${displayFileCount} PDFs.` : ""}
      </p>
    </div>
  );
}

function safeParse(spec: string, total: number): number[] {
  try {
    return parsePageSelection(spec, total);
  } catch {
    return [];
  }
}
