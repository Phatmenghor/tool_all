"use client";

/* Visual page chooser shared by Delete / Extract / Rotate (click pages) and Rearrange (drag pages). */
import { ArrowDownUp, Ban, CheckCheck, FlipHorizontal2, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppButton, AppInput } from "@/components/custom";
import { parsePageSelection, renderPdfPagesToImages } from "@/tools/pdf/pdf-shared";
import { cn } from "@/lib/utils";

export interface PagePickerProps {
  file: File | null;
  pageCount: number;
  mode: "select" | "order";
  value: string;
  onChange: (v: string) => void;
  /** Word used in the hint, e.g. "remove", "extract", "rotate". */
  verb?: string;
  /** Blank selection means every page (Rotate). */
  blankMeansAll?: boolean;
  fileCount?: number;
  disabled?: boolean;
  /** Select every page as soon as a PDF is added (not for tools that destroy the selection, like Delete). */
  autoSelectAll?: boolean;
}

/** Pages drawn at once; long PDFs show the rest on request so the screen stays light. */
const PAGE_STEP = 24;

/** Lazy thumbnail: renders only once the card scrolls into view. */
function useThumb(file: File | null, page: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [ratio, setRatio] = useState(1.414);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || !file) return;
    let cancelled = false;
    let u: string | null = null;
    setUrl(null);
    renderPdfPagesToImages(file, "thumb", { pages: String(page), dpi: 36, format: "jpeg" })
      .then(([r]) => { if (cancelled || !r) return; u = URL.createObjectURL(r.blob); setRatio(r.height / Math.max(1, r.width)); setUrl(u); })
      .catch(() => undefined);
    return () => { cancelled = true; if (u) URL.revokeObjectURL(u); };
  }, [seen, file, page]);
  return { ref, url, ratio };
}

function Thumb({ file, page, children, className, ...rest }: { file: File | null; page: number; children?: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  const { ref, url, ratio } = useThumb(file, page);
  return (
    <div ref={ref} className={cn("relative w-full overflow-hidden rounded-md border bg-white shadow-sm", className)} style={{ aspectRatio: `1 / ${ratio}` }} {...rest}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" draggable={false} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /></div>
      )}
      {children}
    </div>
  );
}

/** [1,2,3,5] -> "1-3, 5" */
export function pagesToSpec(pages: number[]): string {
  const s = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i + 0 ? (j === i + 1 ? `${s[i]}, ${s[j]}` : `${s[i]}-${s[j]}`) : `${s[i]}`);
    i = j + 1;
  }
  return out.join(", ");
}

export function PagePicker({ file, pageCount, mode, value, onChange, verb = "choose", blankMeansAll, fileCount = 1, disabled, autoSelectAll }: PagePickerProps) {
  const [limit, setLimit] = useState(PAGE_STEP);
  useEffect(() => setLimit(PAGE_STEP), [file]);
  const total = Math.min(pageCount, limit);
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const selected = useMemo(() => new Set(mode === "select" && value.trim() ? safeParse(value, pageCount).map((i) => i + 1) : []), [mode, value, pageCount]);
  const order = useMemo(() => {
    const ident = Array.from({ length: pageCount }, (_, i) => i + 1);
    if (mode !== "order" || !value.trim()) return ident;
    const o = safeParse(value, pageCount).map((i) => i + 1);
    return o.length === pageCount ? o : ident;
  }, [mode, value, pageCount]);

  // an untouched order means "keep as is", so write it out instead of leaving the engine's blank = reverse
  useEffect(() => {
    if (mode === "order" && file && pageCount > 0 && !value.trim()) onChange(order.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, file, pageCount]);

  // pick every page up front; the user then unticks what they do not want
  useEffect(() => {
    if (mode === "select" && autoSelectAll && file && pageCount > 0 && !value.trim()) onChange(pagesToSpec(Array.from({ length: pageCount }, (_, i) => i + 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, autoSelectAll, file, pageCount]);

  if (!file) return <p className="text-xs text-muted-foreground">Add a PDF above to pick its pages here.</p>;

  const all = Array.from({ length: pageCount }, (_, i) => i + 1);
  const setSel = (p: number[]) => onChange(pagesToSpec(p));
  const toggle = (n: number) => { const s = new Set(selected); if (s.has(n)) s.delete(n); else s.add(n); setSel([...s]); };
  const tool = (label: string, icon: React.ReactNode, fn: () => void) => (
    <AppButton key={label} type="button" size="sm" variant="ghost" disabled={disabled} aria-label={label} title={label} onClick={fn} className="gap-1.5">{icon}<span className="hidden sm:inline">{label}</span></AppButton>
  );
  const move = (from: number, to: number) => {
    if (from === to) return;
    const o = [...order];
    const [x] = o.splice(from, 1);
    o.splice(to, 0, x);
    onChange(o.join(", "));
  };
  const commitText = () => {
    if (mode === "order") { const o = safeParse(text, pageCount); if (o.length === pageCount) onChange(o.map((i) => i + 1).join(", ")); else setText(value); }
    else onChange(text.trim());
  };

  const summary = mode === "select"
    ? selected.size === 0
      ? blankMeansAll ? `No page picked, so every page will be ${verb}d.` : `Tap the pages you want to ${verb}.`
      : `${selected.size} of ${pageCount} page${pageCount === 1 ? "" : "s"} to ${verb}`
    : "Drag a page to a new spot.";

  return (
    <div className="space-y-3" data-testid="page-picker">
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/30 p-1.5">
        {mode === "select" ? (
          <>
            {tool("All", <CheckCheck className="h-4 w-4" />, () => setSel(all))}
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
        <AppInput value={text} disabled={disabled} aria-label={mode === "order" ? "Page order" : "Pages"} data-testid="page-picker-text"
          placeholder={mode === "order" ? "4, 2, 1, 3" : "e.g. 1-3, 5, last"} onChange={(e) => setText(e.target.value)} onBlur={commitText}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} className="ml-auto h-8 w-full rounded-lg text-xs sm:w-52" />
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6" role={mode === "select" ? "group" : "list"} aria-label="Pages">
        {(mode === "select" ? all.slice(0, total) : order.slice(0, total)).map((n, idx) => {
          const on = selected.has(n);
          return mode === "select" ? (
            <button key={n} type="button" disabled={disabled} aria-pressed={on} aria-label={`Page ${n}`} data-testid={`pick-page-${n}`} onClick={() => toggle(n)}
              className={cn("space-y-1 rounded-xl border p-1.5 text-center transition", on ? "border-primary bg-primary/10 ring-2 ring-primary/40" : "border-border/70 hover:border-primary/50")}>
              <Thumb file={file} page={n} className={on ? "border-primary" : "border-border"}>
                {on && <span className="absolute inset-0 bg-primary/25" aria-hidden="true" />}
                {on && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">✓</span>}
              </Thumb>
              <span className={cn("block text-[11px] font-medium tabular-nums", on && "text-primary")}>{n}</span>
            </button>
          ) : (
            <div key={n} role="listitem" draggable={!disabled} data-testid={`order-page-${idx}`}
              onDragStart={(e) => { setDragFrom(idx); e.dataTransfer.effectAllowed = "move"; }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(idx); }}
              onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) move(dragFrom, idx); setDragFrom(null); setDragOver(null); }}
              onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
              className={cn("cursor-grab space-y-1 rounded-xl border p-1.5 text-center transition active:cursor-grabbing", dragOver === idx && dragFrom !== idx ? "border-primary bg-primary/10" : "border-border/70", dragFrom === idx && "opacity-40")}>
              <Thumb file={file} page={n} className="border-border" />
              <span className="block text-[11px] font-medium tabular-nums">{n}<span className="text-muted-foreground"> → {idx + 1}</span></span>
            </div>
          );
        })}
      </div>
      {pageCount > total && (
        <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-dashed border-border/70 p-3 text-xs text-muted-foreground" data-testid="page-picker-more">
          <span className="text-lg leading-none">…</span>
          <span>{pageCount - total} more page{pageCount - total === 1 ? "" : "s"} not shown{mode === "select" ? " (All, Odd, Even and the box above still cover them)" : ""}</span>
          <AppButton type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setLimit((l) => l + PAGE_STEP)}>Show {Math.min(PAGE_STEP, pageCount - total)} more</AppButton>
        </div>
      )}
      <p className="text-xs text-muted-foreground" aria-live="polite">{summary}{fileCount > 1 ? ` Applies to all ${fileCount} PDFs.` : ""}</p>
    </div>
  );
}

function safeParse(spec: string, total: number): number[] {
  try { return parsePageSelection(spec, total); } catch { return []; }
}
