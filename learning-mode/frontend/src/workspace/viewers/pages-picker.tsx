"use client";

/* The page grid: every page of the open PDF as a thumbnail. Select pages (click), put them in a new order (drag), or just look.
 * Writes the same "1-3, 5" / "3, 1, 2" text the engines read, so the number box and the grid always agree. */
import { ArrowDownUp, Ban, Check, FlipHorizontal2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppButton, AppInput } from "@/components/custom";
import { PdfFileSwitcher } from "@/components/tools/pdf/pdf-file-switcher";
import { pagesToSpec } from "@/components/tools/pdf/pages-spec";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { parsePageSelection } from "@/tools/pdf/pdf-shared";
import { PageThumb } from "./pages-thumb";

export interface PagesPickerFile {
  id: string;
  name: string;
  file: File;
  pageCount: number;
  password?: string;
}

export interface PagesPickerProps {
  files: PagesPickerFile[];
  fileIndex: number;
  onFileIndex: (i: number) => void;
  /** The page shown large next to the grid. */
  activePage: number;
  onActivePage: (page: number) => void;
  mode: "select" | "order" | "view";
  value?: string;
  onChange?: (v: string) => void;
  /** Word used in the summary: "remove", "extract", "rotate", "convert", "move". */
  verb?: string;
  /** An empty selection means every page (Rotate, Convert). */
  blankMeansAll?: boolean;
  /** Pick every page as soon as a PDF arrives (not for tools that destroy the selection, like Remove pages). */
  autoSelectAll?: boolean;
  /** Degrees to show the selected pages turned (a live Rotate preview). */
  rotation?: number;
  /** Page groups a split will make, e.g. ["1-3", "4-6"]: the grid marks where each part starts. */
  groups?: string[] | null;
  disabled?: boolean;
}

const PAGE_STEP = 90;
const PART_COLORS = [
  "bg-info text-info-foreground",
  "bg-processing text-processing-foreground",
  "bg-warning text-warning-foreground",
  "bg-success text-success-foreground",
  "bg-error text-error-foreground",
  "bg-network text-network-foreground",
];

function safeParse(spec: string, total: number): number[] {
  try {
    return parsePageSelection(spec, total);
  } catch {
    return [];
  }
}

/** Page thumbnails to select, reorder and rotate. */
export function PagesPicker({
  files,
  fileIndex,
  onFileIndex,
  activePage,
  onActivePage,
  mode,
  value = "",
  onChange,
  verb = "choose",
  blankMeansAll,
  autoSelectAll,
  rotation = 0,
  groups,
  disabled,
}: PagesPickerProps) {
  const { t } = useOptionalI18n();
  const idx = Math.min(fileIndex, Math.max(0, files.length - 1));
  const cur = files[idx] ?? null;
  const total = cur?.pageCount ?? 0;
  const [text, setText] = useState(value);
  const [limit, setLimit] = useState(PAGE_STEP);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
  useEffect(() => setText(value), [value]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
  useEffect(() => setLimit(PAGE_STEP), [cur?.id]);

  const selected = useMemo(
    () => new Set(mode === "select" && value.trim() ? safeParse(value, total).map((i) => i + 1) : []),
    [mode, value, total],
  );
  const order = useMemo(() => {
    const ident = Array.from({ length: total }, (_, i) => i + 1);
    if (mode !== "order" || !value.trim()) return ident;
    const o = safeParse(value, total).map((i) => i + 1);
    return o.length === total ? o : ident;
  }, [mode, value, total]);
  const partOf = useMemo(() => {
    const map = new Map<number, { part: number; first: boolean }>();
    (groups ?? []).forEach((g, part) => safeParse(g, total).forEach((i, k) => map.set(i + 1, { part, first: k === 0 })));
    return map;
  }, [groups, total]);

  // An untouched order means "keep as is", so write it out instead of leaving blank (= reverse).
  useEffect(() => {
    if (mode === "order" && cur && total > 0 && !value.trim()) onChange?.(order.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the mode, page or page count changes, not on each edit of the value
  }, [mode, cur?.id, total]);
  // Pick every page up front; the visitor then unticks what they do not want.
  useEffect(() => {
    if (mode === "select" && autoSelectAll && cur && total > 0 && !value.trim())
      onChange?.(pagesToSpec(Array.from({ length: total }, (_, i) => i + 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the mode, page or page count changes, not on each edit of the value
  }, [mode, autoSelectAll, cur?.id, total]);

  if (!cur)
    return (
      <p className="p-4 text-sm text-muted-foreground" data-testid="pages-empty">
        {t("pdfws.addToSeePages")}
      </p>
    );

  const all = Array.from({ length: total }, (_, i) => i + 1);
  const setSel = (p: number[]) => onChange?.(pagesToSpec(p));
  const toggle = (n: number) => {
    const s = new Set(selected);
    if (s.has(n)) s.delete(n);
    else s.add(n);
    setSel([...s]);
  };
  const move = (from: number, to: number) => {
    if (from === to) return;
    const o = [...order];
    const [x] = o.splice(from, 1);
    o.splice(to, 0, x);
    onChange?.(o.join(", "));
  };
  const commitText = () => {
    if (mode === "order") {
      const o = safeParse(text, total);
      if (o.length === total) onChange?.(o.map((i) => i + 1).join(", "));
      else setText(value);
    } else onChange?.(text.trim());
  };
  const tool = (label: string, icon: React.ReactNode, fn: () => void, testId: string) => (
    <AppButton
      key={label}
      type="button"
      size="sm"
      variant="ghost"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={fn}
      data-testid={testId}
      className="gap-1.5"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </AppButton>
  );

  const list = mode === "order" ? order : all;
  const summary =
    mode === "select"
      ? selected.size === 0
        ? blankMeansAll
          ? t("pdfws.noneSoAll", { verb })
          : t("pdfws.tapToPick", { verb })
        : t("pdfws.selectedOf", { count: selected.size, total, verb })
      : mode === "order"
        ? t("pdfws.dragToMove")
        : groups
          ? t("pdfws.partsCount", { count: groups.length })
          : t("pdfws.pagesCount", { count: total });
  const turned = (n: number) =>
    rotation !== 0 && (mode === "select" ? (selected.size === 0 ? Boolean(blankMeansAll) : selected.has(n)) : false);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="pages-picker">
      <div className="shrink-0 space-y-2 border-b border-border/50 p-2">
        <PdfFileSwitcher items={files} index={idx} onIndexChange={(i) => onFileIndex(i)} />
        {mode !== "view" && (
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/30 p-1">
            {mode === "select" ? (
              <>
                {tool(t("pdfws.all"), <Check className="h-4 w-4" />, () => setSel(all), "pages-all")}
                {tool(t("pdfws.none"), <Ban className="h-4 w-4" />, () => setSel([]), "pages-none")}
                {tool(
                  t("pdfws.odd"),
                  <span className="text-xs font-semibold">1·3</span>,
                  () => setSel(all.filter((n) => n % 2 === 1)),
                  "pages-odd",
                )}
                {tool(
                  t("pdfws.even"),
                  <span className="text-xs font-semibold">2·4</span>,
                  () => setSel(all.filter((n) => n % 2 === 0)),
                  "pages-even",
                )}
                {tool(
                  t("pdfws.invert"),
                  <FlipHorizontal2 className="h-4 w-4" />,
                  () => setSel(all.filter((n) => !selected.has(n))),
                  "pages-invert",
                )}
              </>
            ) : (
              <>
                {tool(
                  t("pdfws.reverse"),
                  <ArrowDownUp className="h-4 w-4" />,
                  () => onChange?.([...order].reverse().join(", ")),
                  "pages-reverse",
                )}
                {tool(t("pdfws.reset"), <RotateCcw className="h-4 w-4" />, () => onChange?.(all.join(", ")), "pages-reset")}
              </>
            )}
            <AppInput
              value={text}
              disabled={disabled}
              aria-label={mode === "order" ? t("pdfws.pageOrder") : t("pdfws.pages")}
              data-testid="page-picker-text"
              placeholder={mode === "order" ? "4, 2, 1, 3" : "1-3, 5, last"}
              onChange={(e) => setText(e.target.value)}
              onBlur={commitText}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="ml-auto h-8 w-full rounded-lg text-xs sm:w-44"
            />
          </div>
        )}
      </div>

      <ul
        role={mode === "order" ? "list" : "group"}
        aria-label={t("pdfws.pages")}
        className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] content-start gap-2.5 overflow-y-auto p-3"
        data-testid="pages-grid"
      >
        {list.slice(0, limit).map((n, pos) => {
          const on = selected.has(n);
          const part = partOf.get(n);
          const isActive = n === activePage;
          const handleClick = () => {
            onActivePage(n);
            if (mode === "select" && !disabled) toggle(n);
          };
          return (
            <li
              key={n}
              draggable={mode === "order" && !disabled}
              data-testid={mode === "order" ? `order-page-${pos}` : `pick-page-${n}`}
              onDragStart={(e) => {
                setDragFrom(pos);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(n));
              }}
              onDragOver={(e) => {
                if (mode !== "order") return;
                e.preventDefault();
                setDragOver(pos);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null) move(dragFrom, pos);
                setDragFrom(null);
                setDragOver(null);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
              className={cn(
                "min-w-0 rounded-lg",
                mode === "order" && "cursor-grab active:cursor-grabbing",
                dragFrom === pos && "opacity-40",
              )}
            >
              <AppButton
                bare
                type="button"
                onClick={handleClick}
                onKeyDown={(e) => {
                  if (mode !== "order" || disabled) return;
                  if (e.key === "ArrowLeft" && pos > 0) {
                    e.preventDefault();
                    move(pos, pos - 1);
                  } else if (e.key === "ArrowRight" && pos < list.length - 1) {
                    e.preventDefault();
                    move(pos, pos + 1);
                  }
                }}
                aria-pressed={mode === "select" ? on : undefined}
                aria-label={mode === "order" ? t("pdfws.pageMoveLabel", { page: n, position: pos + 1 }) : t("pdfws.pageLabel", { page: n })}
                data-testid={mode === "select" ? `pick-page-btn-${n}` : undefined}
                className={cn(
                  "block w-full rounded-lg border-2 p-1 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-primary/50 motion-reduce:transition-none",
                  on
                    ? "border-primary bg-primary/10"
                    : dragOver === pos && dragFrom !== pos
                      ? "border-primary bg-primary/10"
                      : isActive
                        ? "border-primary/50 bg-muted/40"
                        : "border-transparent hover:border-border",
                )}
              >
                <PageThumb file={cur.file} page={n} password={cur.password} rotation={turned(n) ? rotation : 0}>
                  {on && (
                    <span
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
                      aria-hidden="true"
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                  {part?.first && (
                    <span
                      className={cn(
                        "absolute left-1 top-1 rounded px-1.5 py-0.5 text-xs font-semibold shadow",
                        PART_COLORS[part.part % PART_COLORS.length],
                      )}
                    >
                      {t("pdfws.part", { n: part.part + 1 })}
                    </span>
                  )}
                </PageThumb>
                <span
                  className={cn(
                    "mt-1 flex items-center justify-center gap-1 text-xs tabular-nums",
                    part ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {mode === "order" ? (
                    <>
                      {n}
                      <span className="text-muted-foreground">→ {pos + 1}</span>
                    </>
                  ) : (
                    n
                  )}
                  {part && (
                    <span className={cn("h-1.5 w-1.5 rounded-full", PART_COLORS[part.part % PART_COLORS.length])} aria-hidden="true" />
                  )}
                </span>
              </AppButton>
            </li>
          );
        })}
        {list.length > limit && (
          <li className="col-span-full">
            <AppButton
              bare
              type="button"
              data-testid="page-picker-more"
              onClick={() => setLimit((l) => l + PAGE_STEP)}
              className="h-9 w-full rounded-lg border border-dashed border-border px-3 text-sm text-muted-foreground hover:text-foreground"
            >
              {t("pdfws.showMore", { count: list.length - limit })}
            </AppButton>
          </li>
        )}
      </ul>

      <p
        className="shrink-0 truncate border-t border-border/50 px-3 py-1.5 text-xs text-muted-foreground"
        aria-live="polite"
        data-testid="pages-summary"
      >
        {summary}
        {files.length > 1 && mode !== "view" ? ` · ${t("pdfws.appliesToAll", { count: files.length })}` : ""}
      </p>
    </div>
  );
}
