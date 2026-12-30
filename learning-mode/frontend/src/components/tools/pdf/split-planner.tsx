"use client";

/* Split PDF planner: pick how to cut with icon cards, fill the ONE input that mode needs, and see the files it will make. */
import { useState } from "react";
import { AlertTriangle, Files, FileText, Ruler, Scissors, SplitSquareHorizontal } from "lucide-react";
import { AppAlert, AppInput, AppToggleButton } from "@/components/custom";
import { balancedPartRanges } from "@/tools/pdf/organize-engines";
import { parsePageSelection } from "@/tools/pdf/pdf-shared";
import { cn } from "@/lib/utils";
import { PdfFileSwitcher } from "./pdf-file-switcher";
import { usePdfUi } from "./pdf-ui-i18n";

interface SplitItem {
  id: string;
  name: string;
  pageCount: number;
}

interface Props {
  values: Record<string, unknown>;
  setValues: (patch: Record<string, unknown>) => void;
  /** Pages of the first PDF (used for the live summary when items is not passed). */
  pageCount?: number;
  items?: SplitItem[];
  fileCount: number;
  disabled?: boolean;
}

const MODES = [
  { id: "every-page", label: "Every page", hint: "One file per page", Icon: FileText },
  { id: "every-n", label: "Groups", hint: "Every N pages", Icon: Files },
  { id: "parts", label: "Equal parts", hint: "Into N files", Icon: SplitSquareHorizontal },
  { id: "ranges", label: "Ranges", hint: "Pick pages", Icon: Scissors },
  { id: "size", label: "File size", hint: "Max MB each", Icon: Ruler },
] as const;

const posInt = (v: unknown, d: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? n : d;
};

/** Page groups a mode makes, or null when it can't be known without building the files (size mode). */
export function planSplit(values: Record<string, unknown>, total: number): string[] | null {
  if (total <= 0) return [];
  const mode = String(values.mode ?? "every-page");
  const range = (a: number, b: number) => (a === b ? `${a}` : `${a}-${b}`);
  if (mode === "every-page") return Array.from({ length: total }, (_, i) => `${i + 1}`);
  if (mode === "every-n") {
    const step = Math.min(total, posInt(values.every, 2));
    const out: string[] = [];
    for (let s = 1; s <= total; s += step) out.push(range(s, Math.min(total, s + step - 1)));
    return out;
  }
  if (mode === "parts") {
    return balancedPartRanges(total, posInt(values.parts, 2)).map(([a, b]) => range(a + 1, b + 1));
  }
  if (mode === "ranges") {
    const groups = String(values.ranges ?? "")
      .split(";")
      .map((g) => g.trim())
      .filter(Boolean);
    return groups
      .map((g) => {
        try {
          return parsePageSelection(g, total).length ? g : "";
        } catch {
          return "";
        }
      })
      .filter(Boolean);
  }
  return null;
}

export function SplitPlanner({ values, setValues, pageCount, items = [], fileCount, disabled }: Props) {
  const tr = usePdfUi();
  const [pdfIdx, setPdfIdx] = useState(0);
  const safeIdx = Math.min(pdfIdx, Math.max(0, items.length - 1));
  const activeItem = items[safeIdx];
  const mode = String(values.mode ?? "every-page");
  const total = activeItem?.pageCount ?? pageCount ?? 0;
  const plan = total ? planSplit(values, total) : null;
  const rawRanges = String(values.ranges ?? "").trim();
  const rawRangeGroups =
    mode === "ranges"
      ? rawRanges
          .split(";")
          .map((g) => g.trim())
          .filter(Boolean)
      : [];
  const hasInvalidRanges = mode === "ranges" && total > 0 && rawRangeGroups.length > 0 && (plan?.length ?? 0) < rawRangeGroups.length;
  const num = (key: string, label: string, min: number, max: number, def: number, suffix: string, step = 1) => (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <AppInput
        type="number"
        min={min}
        max={max}
        step={step}
        value={String(values[key] ?? def)}
        placeholder={String(def)}
        disabled={disabled}
        aria-label={label}
        data-testid={`split-${key}`}
        onChange={(e) => setValues({ [key]: e.target.value === "" ? "" : Number(e.target.value) })}
        className="h-[var(--control-md)] w-24 rounded-lg text-center tabular-nums"
      />
      <span className="text-sm text-muted-foreground">{suffix}</span>
    </div>
  );

  return (
    <div className="space-y-4" data-testid="split-planner">
      <div role="radiogroup" aria-label={tr("Split mode")} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {MODES.map(({ id, label, hint, Icon }) => {
          const on = mode === id;
          return (
            <AppToggleButton
              key={id}
              active={on}
              role="radio"
              disabled={disabled}
              data-testid={`split-mode-${id}`}
              onClick={() => setValues({ mode: id })}
              className={cn(
                "flex min-w-0 flex-col items-center gap-1 rounded-2xl border p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                on
                  ? "border-primary bg-selected text-selected-foreground ring-2 ring-primary/40"
                  : "border-border/70 hover:border-primary/50 hover:bg-muted/40",
              )}
            >
              <Icon className={cn("h-5 w-5 shrink-0", on ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
              <span className={cn("break-words text-sm font-medium", on && "text-primary")}>{tr(label)}</span>
              <span className="break-words text-xs text-muted-foreground">{tr(hint)}</span>
            </AppToggleButton>
          );
        })}
      </div>

      <div className="min-h-9">
        {mode === "every-n" && num("every", tr("Pages per file"), 1, 500, 2, tr("pages"))}
        {mode === "parts" && num("parts", tr("Split into"), 2, 100, 2, tr("files"))}
        {mode === "size" && num("maxMb", tr("Max size"), 0.1, 100, 2, "MB", 0.5)}
        {mode === "ranges" && (
          <div className="space-y-1.5">
            <AppInput
              value={String(values.ranges ?? "")}
              disabled={disabled}
              placeholder="1-3; 4; 5-last"
              aria-label={tr("Page ranges")}
              data-testid="split-ranges"
              onChange={(e) => setValues({ ranges: e.target.value })}
              className="rounded-lg"
            />
            <p className="text-xs text-muted-foreground">
              {tr("Each group between “;” becomes its own file. Use commas inside a group (1-2, 5) to join pages.")}
            </p>
          </div>
        )}
        {mode === "every-page" && <p className="text-sm text-muted-foreground">{tr("Every page is saved as its own PDF.")}</p>}
      </div>

      <div className="rounded-2xl border border-border/60 bg-muted/30 p-3 text-sm" data-testid="split-summary" aria-live="polite">
        {!total ? (
          <span className="text-muted-foreground">{tr("Add a PDF to see what it will make.")}</span>
        ) : (
          <div className="space-y-2">
            <PdfFileSwitcher
              label={tr("Preview PDF:")}
              ariaLabel={tr("Select PDF to preview split")}
              testId="split-planner-pdf-select"
              showCount={false}
              className="border-0 bg-transparent p-0"
              items={items}
              index={safeIdx}
              onIndexChange={setPdfIdx}
            />
            {plan === null ? (
              <span>{tr("Splits into files of up to {{mb}} MB, keeping whole pages together.", { mb: String(values.maxMb ?? 2) })}</span>
            ) : plan.length === 0 ? (
              rawRangeGroups.length > 0 ? (
                <AppAlert look="compact" role="alert" data-testid="split-range-warning">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr("No pages match “{{spec}}” in this {{total}}-page PDF.", { spec: rawRanges, total })}</span>
                </AppAlert>
              ) : (
                <span className="text-muted-foreground">{tr("Type the pages for each file to see the result.")}</span>
              )
            ) : (
              <>
                <p>
                  <span className="font-medium tabular-nums">
                    {tr(plan.length === 1 ? "{{count}} file from {{total}} pages" : "{{count}} files from {{total}} pages", {
                      count: plan.length,
                      total,
                    })}
                  </span>
                  {fileCount > 1
                    ? tr(" · Previewing {{name}}; {{count}} PDFs total", { name: activeItem?.name ?? "PDF", count: fileCount })
                    : ""}
                </p>
                {hasInvalidRanges && (
                  <AppAlert look="compact" role="status" className="text-warning [&>svg]:text-warning" data-testid="split-range-warning">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr("Some ranges do not match this {{total}}-page PDF. Fix them before splitting.", { total })}</span>
                  </AppAlert>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {plan.slice(0, 24).map((g, i) => (
                    <span key={i} className="rounded-lg border border-border bg-background px-2 py-0.5 text-xs tabular-nums">
                      {g}
                    </span>
                  ))}
                  {plan.length > 24 && <span className="text-xs text-muted-foreground">{tr("+{{n}} more", { n: plan.length - 24 })}</span>}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
