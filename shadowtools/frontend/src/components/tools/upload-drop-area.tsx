"use client";

/** Upload drop area component (tools area). */
import type { DragEvent, KeyboardEvent, ReactNode } from "react";
import { Plus, UploadCloud } from "lucide-react";

import { fileExtLabel, fileKind } from "@/components/tools/file-kind";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

interface Props {
  /** Main line, e.g. "Drop your file here". */
  title: string;
  /** Button text, e.g. "Choose file". */
  cta: string;
  /** Accessible name of the drop area. */
  ariaLabel: string;
  /** Accepted types / limits: read by screen readers only, so the box stays clean. */
  hint?: string;
  hintId?: string;
  /** Files are already added: show a slim "add more / replace" bar instead of the big area. */
  compact?: boolean;
  /** Text of the slim bar, e.g. "Add more files" or "Replace file". */
  compactTitle?: string;
  dragging: boolean;
  disabled?: boolean;
  onOpen: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
  onDragOver: (e: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent<HTMLDivElement>) => void;
  /** Leave room on the right of the slim bar for a button laid over it (e.g. Clear). */
  reserveRight?: boolean;
  /** The hidden <input type="file">. */
  children: ReactNode;
  testId?: string;
}

/** The upload area every tool shares: a clean drop target, then a slim bar once files are added. */
export function UploadDropArea({
  title,
  cta,
  ariaLabel,
  hint,
  hintId,
  compact,
  compactTitle,
  reserveRight,
  dragging,
  disabled,
  onOpen,
  onKeyDown,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
  testId,
}: Props) {
  const { t } = useOptionalI18n();
  const common = {
    role: "button" as const,
    tabIndex: disabled ? -1 : 0,
    "aria-label": ariaLabel,
    "aria-describedby": hint && hintId ? hintId : undefined,
    "aria-disabled": disabled,
    "data-testid": testId,
    "data-dragging": dragging || undefined,
    onClick: () => !disabled && onOpen(),
    onKeyDown,
    onDragOver,
    onDragLeave,
    onDrop,
  };
  const hintEl = hint ? (
    <span id={hintId} className="sr-only">
      {hint}
    </span>
  ) : null;

  if (compact && !dragging) {
    return (
      <div
        {...common}
        className={cn(
          "group flex min-h-[78px] cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-dashed border-border/80 bg-gradient-to-b from-primary/[0.04] to-muted/15 px-4 py-3.5 transition-all duration-200 hover:border-primary/60 hover:from-primary/[0.08] hover:to-primary/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-5",
          reserveRight && "pr-14 sm:pr-28",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/20 transition-colors group-hover:bg-primary/15"
          aria-hidden="true"
        >
          <Plus className="h-5 w-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span title={compactTitle ?? title} className="truncate text-sm font-semibold text-foreground">
            {compactTitle ?? title}
          </span>
          <span className="truncate text-xs text-muted-foreground">{t("workspace.dropFiles")}</span>
        </span>
        {hintEl}
        {children}
      </div>
    );
  }

  return (
    <div
      {...common}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6 sm:py-12",
        dragging
          ? "scale-[1.01] border-primary bg-primary/10 shadow-md ring-4 ring-primary/10"
          : "border-border/70 bg-gradient-to-b from-primary/[0.04] to-transparent hover:border-primary/50 hover:from-primary/[0.07]",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <span className="relative flex h-14 w-14 items-center justify-center" aria-hidden="true">
        <span
          className={cn(
            "absolute inset-0 rounded-2xl bg-primary/15 blur-md transition-opacity duration-300",
            dragging ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          )}
        />
        <span
          className={cn(
            "relative flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-1 ring-inset ring-primary/20 transition-transform duration-200 group-hover:-translate-y-0.5",
            dragging && "-translate-y-1 scale-105",
          )}
        >
          <UploadCloud className="h-7 w-7" strokeWidth={1.75} />
        </span>
      </span>
      <p className="max-w-sm text-base font-semibold leading-snug text-foreground">{dragging ? t("workspace.dropHere") : title}</p>
      <span className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/25 transition-colors group-hover:bg-primary/90">
        <UploadCloud className="h-4 w-4" aria-hidden="true" />
        {cta}
      </span>
      {hintEl}
      {children}
    </div>
  );
}

/** File-type tile for an uploaded file row; turns red / amber when the file failed or needs a password. */
export function FileTypeTile({ filename, status, className }: { filename: string; status?: string; className?: string }) {
  const kind = fileKind(filename);
  const ext = fileExtLabel(filename);
  const tone =
    status === "error"
      ? "bg-destructive/10 text-destructive ring-destructive/25"
      : status === "needsPassword"
        ? "bg-amber-500/10 text-amber-600 ring-amber-500/25 dark:text-amber-400"
        : kind.tone;
  return (
    <span
      className={cn(
        "flex h-10 w-10 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl ring-1 ring-inset sm:h-11 sm:w-11",
        tone,
        className,
      )}
      aria-hidden="true"
    >
      <kind.Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
      {ext && <span className="text-[8px] font-bold leading-none tracking-wide">{ext}</span>}
    </span>
  );
}
