"use client";

/* Small building blocks shared by the calculator, converter, date/time, colour and QR screens: big result cards, stat tiles, tables, bars. */
import { copyText } from "@/components/shared/common/copy-text";
import { Check, Copy } from "lucide-react";
import { AppButton, AppTable, AppTableBody, AppTableCell, AppTableHead, AppTableHeaderCell, AppTableRow } from "@/components/custom";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useMsg, type Msg } from "./messages";

export type Rec = Record<string, unknown>;
export type Fmt = "text" | "money" | "num" | "pct" | "hex";

const NUMERIC = /^-?\d+(\.\d+)?$/;

/** A numeric string or number shown with thousands separators in the visitor's language; anything else is returned as it is. */
export function formatValue(value: unknown, fmt: Fmt, intl: string): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return String(value);
  const raw = String(value);
  if (fmt === "text" || fmt === "hex") return raw;
  if (!NUMERIC.test(raw)) return raw;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) >= 1e15) return raw;
  const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
  const digits = fmt === "money" ? 2 : Math.min(decimals, 20);
  const out = new Intl.NumberFormat(intl, {
    minimumFractionDigits: fmt === "money" ? 2 : Math.min(digits, decimals),
    maximumFractionDigits: fmt === "money" ? 2 : digits,
  }).format(n);
  return fmt === "pct" ? `${out}%` : out;
}

/** Copy text to the clipboard and flash a check mark. */
export function useCopy(): { copied: string | null; copy: (text: string, id?: string) => void } {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback((text: string, id = "") => {
    const done = () => {
      setCopied(id || text);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), 1400);
    };
    void copyText(text).then((ok) => ok && done());
  }, []);
  return { copied, copy };
}

/** Icon button that copies text and shows a check mark. */
export function CopyButton({ text, id, className, label }: { text: string; id?: string; className?: string; label?: string }) {
  const { m } = useMsg();
  const { copied, copy } = useCopy();
  const on = copied === (id || text);
  return (
    <AppButton
      type="button"
      variant="ghost"
      size="icon"
      onClick={() => copy(text, id)}
      aria-label={label ?? m("u.copy")}
      title={on ? m("u.copied") : (label ?? m("u.copy"))}
      className={cn("h-7 w-7 shrink-0 rounded-md", className)}
    >
      {on ? (
        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </AppButton>
  );
}

/** The one big answer. */
export function HeroCard({
  label,
  value,
  sub,
  copyText,
  testId,
  tone,
  children,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  copyText?: string;
  testId?: string;
  tone?: "primary" | "good" | "warn" | "bad";
  children?: ReactNode;
}) {
  const ring =
    tone === "good"
      ? "border-emerald-500/40 bg-emerald-500/5"
      : tone === "warn"
        ? "border-amber-500/40 bg-amber-500/5"
        : tone === "bad"
          ? "border-destructive/40 bg-destructive/5"
          : "border-primary/30 bg-primary/5";
  return (
    <section aria-label={label} data-testid={testId ?? "result-hero"} className={cn("min-w-0 rounded-2xl border p-4 sm:p-5", ring)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        {copyText !== undefined && <CopyButton text={copyText} id="hero" className="-mr-1 -mt-1" />}
      </div>
      <p
        className="mt-1 min-w-0 text-3xl font-bold tabular-nums leading-tight tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-4xl"
        data-testid="hero-value"
      >
        {value}
      </p>
      {sub && <p className="mt-1 break-words text-sm text-muted-foreground">{sub}</p>}
      {children}
    </section>
  );
}

export interface StatItem {
  label: string;
  value: ReactNode;
  hint?: string;
  copy?: string;
  wide?: boolean;
}

/** Grid of labelled result numbers. */
export function StatGrid({ items, testId = "result-stats", cols = 2 }: { items: StatItem[]; testId?: string; cols?: 2 | 3 }) {
  if (!items.length) return null;
  return (
    <dl data-testid={testId} className={cn("grid grid-cols-1 gap-2 min-[420px]:grid-cols-2", cols === 3 && "xl:grid-cols-3")}>
      {items.map((it) => (
        <div
          key={it.label}
          className={cn("min-w-0 rounded-xl border border-border/70 bg-card px-3 py-2.5", it.wide && "min-[420px]:col-span-2")}
        >
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{it.label}</dt>
          <dd className="mt-0.5 flex items-center justify-between gap-1 break-words text-base font-semibold tabular-nums text-foreground">
            <span className="min-w-0 break-words">{it.value}</span>
            {it.copy !== undefined && <CopyButton text={it.copy} id={`stat-${it.label}`} className="h-6 w-6" />}
          </dd>
          {it.hint && <p className="mt-0.5 text-xs text-muted-foreground">{it.hint}</p>}
        </div>
      ))}
    </dl>
  );
}

export interface Column {
  key: string;
  label: string;
  align?: "left" | "right";
  render?: (row: Rec, i: number) => ReactNode;
  mono?: boolean;
}

/** A compact, scrollable table. */
export function DataTable({
  title,
  columns,
  rows,
  testId,
  caption,
  max = 400,
  rowClass,
  onRowClick,
}: {
  title?: string;
  columns: Column[];
  rows: Rec[];
  testId?: string;
  caption?: string;
  max?: number;
  rowClass?: (row: Rec, i: number) => string | undefined;
  onRowClick?: (row: Rec) => void;
}) {
  const { m } = useMsg();
  const shown = rows.slice(0, max);
  return (
    <section data-testid={testId} className="space-y-1.5">
      {title && <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>}
      <div className="max-h-[28rem] overflow-auto rounded-xl border border-border/70 bg-card">
        <AppTable className="w-full min-w-max border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <AppTableHead className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
            <AppTableRow>
              {columns.map((c) => (
                <AppTableHeaderCell
                  key={c.key}
                  scope="col"
                  className={cn(
                    "whitespace-nowrap px-3 py-2 text-xs font-semibold text-muted-foreground",
                    c.align === "right" ? "text-right" : "text-left",
                  )}
                >
                  {c.label}
                </AppTableHeaderCell>
              ))}
            </AppTableRow>
          </AppTableHead>
          <AppTableBody>
            {shown.map((r, i) => (
              <AppTableRow
                key={i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn(
                  "border-t border-border/50",
                  i % 2 === 1 && "bg-muted/20",
                  onRowClick && "cursor-pointer hover:bg-primary/5",
                  rowClass?.(r, i),
                )}
              >
                {columns.map((c) => (
                  <AppTableCell
                    key={c.key}
                    className={cn(
                      "px-3 py-1.5 align-top tabular-nums",
                      c.align === "right" ? "text-right" : "text-left",
                      c.mono && "font-mono text-xs",
                    )}
                  >
                    {c.render ? c.render(r, i) : String(r[c.key] ?? "")}
                  </AppTableCell>
                ))}
              </AppTableRow>
            ))}
          </AppTableBody>
        </AppTable>
      </div>
      {rows.length > shown.length && (
        <p className="text-xs text-muted-foreground">{m("u.showingRows", { shown: shown.length, total: rows.length })}</p>
      )}
    </section>
  );
}

export interface BarPart {
  label: string;
  value: number;
  className: string;
}

/** A stacked share bar with a legend (principal vs interest, monthly payment parts). */
export function SplitBar({
  parts,
  title,
  testId = "split-bar",
  fmtValue,
}: {
  parts: BarPart[];
  title: string;
  testId?: string;
  fmtValue: (n: number) => string;
}) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  if (total <= 0) return null;
  return (
    <figure data-testid={testId} className="space-y-2 rounded-xl border border-border/70 bg-card p-3">
      <figcaption className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</figcaption>
      <div
        className="flex h-3 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={parts.map((p) => `${p.label} ${Math.round((Math.max(0, p.value) / total) * 100)}%`).join(", ")}
      >
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <div key={p.label} className={p.className} style={{ width: `${(p.value / total) * 100}%` }} />
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className={cn("inline-block h-2.5 w-2.5 rounded-sm", p.className)} aria-hidden="true" />
            <span className="text-muted-foreground">{p.label}</span>
            <span className="font-semibold tabular-nums">{fmtValue(p.value)}</span>
            <span className="tabular-nums text-muted-foreground">({Math.round((Math.max(0, p.value) / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** Small note line under a result. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs leading-relaxed text-muted-foreground">{children}</p>
  );
}

/** Leftover scalar values of a report that no card showed, so nothing the tool computed is hidden. */
export function MoreDetails({ data, skip, m, intl }: { data: Rec; skip: Set<string>; m: Msg; intl: string }) {
  const rows = Object.entries(data).filter(([k, v]) => !skip.has(k) && v !== null && v !== undefined && v !== "" && typeof v !== "object");
  if (!rows.length) return null;
  return (
    <details className="rounded-xl border border-border/70 bg-card px-3 py-2" data-testid="more-details">
      <summary className="cursor-pointer select-none text-sm font-medium text-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
        {m("u.moreDetails")}
      </summary>
      <dl className="mt-2 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{m.label(k)}</dt>
            <dd className="break-words font-medium tabular-nums">{formatValue(v, "num", intl)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
