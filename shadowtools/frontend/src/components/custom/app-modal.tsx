/* AppModal: the ONE modal shell of the app (Radix Dialog). Header / scrollable body / sticky footer, shared by form, detail and
 * confirm modals so they all have the same radius, spacing, backdrop, Escape handling and mobile behaviour. */
"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const APP_MODAL_SIZES = {
  sm: "sm:max-w-md modal-w-sm",
  md: "sm:max-w-lg modal-w-md",
  lg: "sm:max-w-2xl modal-w-lg",
  xl: "sm:max-w-3xl modal-w-xl",
  "2xl": "sm:max-w-4xl modal-w-2xl",
  "3xl": "sm:max-w-5xl modal-w-3xl",
  full: "sm:max-w-[min(92vw,72rem)] modal-w-full",
} as const;
export type AppModalSize = keyof typeof APP_MODAL_SIZES;
const LARGE = new Set<AppModalSize>(["2xl", "3xl", "full"]);

export interface AppModalProps {
  open: boolean;
  onClose: () => void;
  size?: AppModalSize;
  className?: string;
  children: React.ReactNode;
}

export function AppModal({ open, onClose, size = "lg", className, children }: AppModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        data-testid="app-modal"
        data-size={size}
        className={cn(
          "outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 [&>button.absolute]:right-4 [&>button.absolute]:top-5",
          "modal-max-h flex max-h-[92vh] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-3xl border border-border bg-card p-0 text-card-foreground shadow-lg",
          APP_MODAL_SIZES[size],
          LARGE.has(size) && "sm:rounded-[var(--r-sheet)]",
          // phones: the same dialog docks to the bottom edge as a sheet (body scrolls, focus handling unchanged)
          "max-sm:bottom-0 max-sm:left-0 max-sm:top-auto max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-[var(--r-sheet)] max-sm:border-x-0 max-sm:border-b-0",
          "max-sm:data-[state=closed]:zoom-out-100 max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=closed]:slide-out-to-left-0 max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=open]:slide-in-from-left-0",
          className,
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

export type AppModalTone = "primary" | "edit" | "detail" | "danger" | "warning" | "info";
const TONES: Record<AppModalTone, string> = {
  primary: "bg-primary/10 text-primary",
  edit: "bg-warning/10 text-warning",
  detail: "bg-muted text-foreground",
  danger: "bg-destructive/10 text-destructive",
  warning: "bg-warning/10 text-warning",
  info: "bg-info/10 text-info",
};

/** Round icon badge used as the header `leading` element. */
export function AppModalIcon({
  tone = "primary",
  children,
  className,
}: {
  tone?: AppModalTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "icon-tile flex h-[var(--control-md)] w-[var(--control-md)] shrink-0 items-center justify-center rounded-full [&_svg]:h-5 [&_svg]:w-5",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface AppModalHeaderProps {
  title: string;
  description?: string;
  /** Icon / avatar shown before the title. */
  leading?: React.ReactNode;
  /** Status / mode badge shown next to the title. */
  badge?: React.ReactNode;
  /** Controls shown at the right of the header, left of the close button (e.g. a language switch). */
  actions?: React.ReactNode;
  className?: string;
}

export function AppModalHeader({ title, description, leading, badge, actions, className }: AppModalHeaderProps) {
  return (
    <header
      data-testid="app-modal-header"
      className={cn(
        "modal-header flex min-h-[5rem] shrink-0 items-center gap-3.5 border-b border-border/80 bg-muted/30 px-6 py-3 pr-16",
        className,
      )}
    >
      {leading}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <DialogTitle title={title} className="title-card min-w-0 truncate">
            {title}
          </DialogTitle>
          {badge}
        </div>
        {description ? (
          <DialogDescription className="mt-0.5 text-sm text-muted-foreground">{description}</DialogDescription>
        ) : (
          <DialogDescription className="sr-only">{title}</DialogDescription>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export interface AppModalBodyProps {
  /** Remove padding (hero banners that bleed to the edges). */
  flush?: boolean;
  /** Inline error banner shown at the top of the body. */
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}

export function AppModalBody({ flush = false, error, className, children }: AppModalBodyProps) {
  return (
    <div
      data-testid="app-modal-body"
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", !flush && "modal-body-pad px-6 py-5 pb-6", className)}
    >
      {error && (
        <div
          role="alert"
          className={cn(
            "mb-4 flex items-start gap-2 rounded-[var(--r-alert)] border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium text-destructive",
            flush && "mx-6 mt-4",
          )}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {children}
    </div>
  );
}

export interface AppModalFooterProps {
  /** Left-hand status / hint (unsaved changes, "Creating...", a helper action). */
  hint?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

export function AppModalFooter({ hint, className, children }: AppModalFooterProps) {
  return (
    <footer
      data-testid="app-modal-footer"
      className={cn(
        "modal-footer flex shrink-0 flex-col-reverse gap-2 border-t border-border/80 bg-muted/30 px-6 py-3.5 max-sm:pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 text-xs text-muted-foreground" aria-live="polite">
        {hint}
      </div>
      <div className="flex flex-col-reverse flex-wrap items-stretch justify-end gap-2.5 sm:flex-row sm:items-center [&>button]:h-10 [&>button]:w-full sm:[&>button]:w-auto">
        {children}
      </div>
    </footer>
  );
}
