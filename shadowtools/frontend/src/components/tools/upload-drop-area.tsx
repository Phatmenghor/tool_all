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
          "group flex min-h-[78px] cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-dashed border-border bg-card px-4 py-3.5 transition-colors duration-200 hover:border-primary/60 hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:px-5",
          reserveRight && "pr-14 sm:pr-28",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <span
          className="icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/20 transition-colors group-hover:bg-primary/15"
          aria-hidden="true"
        >
          <Plus className="h-5 w-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span title={compactTitle ?? title} className="truncate text-sm font-medium text-foreground">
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
        "group relative flex cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:px-6 sm:py-10 min-[1920px]:sm:py-12",
        dragging
          ? "border-primary bg-primary/10 ring-4 ring-primary/10"
          : "border-border bg-card hover:border-primary/50 hover:bg-muted/50",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <span className="relative flex h-14 w-14 items-center justify-center" aria-hidden="true">
        <span className="icon-tile relative flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-primary">
          <UploadCloud className="h-6 w-6" strokeWidth={1.75} />
        </span>
      </span>
      <p className="max-w-sm text-base font-medium leading-snug text-foreground">{dragging ? t("workspace.dropHere") : title}</p>
      <span className="inline-flex min-h-[var(--control-md)] items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors group-hover:bg-primary/90">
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
        ? "bg-warning/10 text-warning ring-warning/25"
        : kind.tone;
  return (
    <span
      className={cn(
        "icon-tile flex h-10 w-10 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl ring-1 ring-inset sm:h-11 sm:w-11",
        tone,
        className,
      )}
      aria-hidden="true"
    >
      <kind.Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
      {ext && <span className="text-xs font-medium leading-none tracking-wide">{ext}</span>}
    </span>
  );
}
