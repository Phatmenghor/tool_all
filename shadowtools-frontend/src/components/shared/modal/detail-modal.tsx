/* DetailModal: the ONE read-only detail dialog (header / scrollable body / footer) used across the app.
 * Compose the body with DetailSection + DetailItem; add footer buttons through `actions` or `onEdit`. */
"use client";

import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const WIDTHS = {
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-3xl",
  "2xl": "sm:max-w-4xl",
  "3xl": "sm:max-w-5xl",
} as const;

export interface DetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Avatar / icon shown before the title in the header. */
  leading?: ReactNode;
  size?: keyof typeof WIDTHS;
  children: ReactNode;
  /** Extra footer buttons (rendered before Close). */
  actions?: ReactNode;
  /** Primary action rendered last (right-most), after Close. */
  primary?: ReactNode;
  /** Adds an Edit button to the footer. */
  onEdit?: () => void;
  editLabel?: string;
  closeLabel?: string;
  /** Remove body padding (for hero images that bleed to the edges). */
  flush?: boolean;
}

export function DetailModal({
  isOpen,
  onClose,
  title,
  description,
  leading,
  size = "lg",
  children,
  actions,
  primary,
  onEdit,
  editLabel = "Edit",
  closeLabel = "Close",
  flush = false,
}: DetailModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn("flex max-h-[92vh] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-3xl p-0", WIDTHS[size])}>
        {/* header */}
        <header className="flex items-center gap-3 border-b border-border px-6 py-4 pr-14">
          {leading}
          <div className="min-w-0">
            <DialogTitle className="truncate text-lg font-semibold">{title}</DialogTitle>
            {description ? <DialogDescription className="truncate text-sm">{description}</DialogDescription> : <DialogDescription className="sr-only">{title} details</DialogDescription>}
          </div>
        </header>

        {/* body */}
        <div className={cn("flex-1 overflow-y-auto", !flush && "px-6 py-5")}>{children}</div>

        {/* footer */}
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-6 py-3">
          {actions}
          <AppButton type="button" variant="secondary" onClick={onClose}>
            {closeLabel}
          </AppButton>
          {onEdit && (
            <AppButton type="button" onClick={onEdit} leftIcon={<Pencil />}>
              {editLabel}
            </AppButton>
          )}
          {primary}
        </footer>
      </DialogContent>
    </Dialog>
  );
}

/** A titled group of items. */
export function DetailSection({ title, children, className, columns = 1 }: { title: string; children: ReactNode; className?: string; columns?: 1 | 2 }) {
  return (
    <section className={cn("rounded-2xl bg-muted/40 p-4 ring-1 ring-border/50", className)}>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      <dl className={cn(columns === 2 ? "grid md:grid-cols-2 md:gap-x-8 [&>div]:border-b [&>div]:border-border/60 [&>div:last-child]:border-0" : "divide-y divide-border/60")}>{children}</dl>
    </section>
  );
}

/** One label / value row. Empty values render a muted "Not set". */
export function DetailItem({ label, value, className }: { label: string; value?: ReactNode; className?: string }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <div className={cn("grid gap-0.5 py-2.5 text-sm sm:grid-cols-[8rem_1fr] sm:gap-3", className)}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words", empty ? "text-muted-foreground" : "font-medium")}>{empty ? "Not set" : value}</dd>
    </div>
  );
}
