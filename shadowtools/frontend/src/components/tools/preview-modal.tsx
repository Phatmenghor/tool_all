"use client";

/** Preview modal component (tools area). */
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Maximize2, Minimize2, X } from "lucide-react";

import { AppButton, AppIconButton } from "@/components/custom";
import { AppDialogOverlay, AppDialogPortal } from "@/components/custom/app-dialog";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

export interface PreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  defaultFullscreen?: boolean;
  allowFullscreenToggle?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

const DISMISS_DISTANCE = 110;

/**
 * Shared preview / editor modal.
 * - Mobile (< 640px): native iOS-style bottom sheet (slides up, rounded top, grab handle,
 *   swipe-down to dismiss, "Done" button, safe-area aware).
 * - Desktop: centered 96vw × 90dvh panel with a Fullscreen / Exit fullscreen toggle.
 */
export function PreviewModal({
  open,
  onOpenChange,
  title,
  subtitle,
  badge,
  headerActions,
  footer,
  defaultFullscreen = false,
  allowFullscreenToggle = true,
  className,
  bodyClassName,
  children,
}: PreviewModalProps) {
  const { t } = useOptionalI18n();
  const [isFullscreen, setIsFullscreen] = React.useState(defaultFullscreen);
  const [dragY, setDragY] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const startYRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setIsFullscreen(defaultFullscreen);
      setDragY(0);
    }
  }, [open, defaultFullscreen]);

  const isMobileViewport = () =>
    typeof window !== "undefined" && typeof window.matchMedia === "function" ? !window.matchMedia("(min-width: 640px)").matches : false;

  const onTouchStart = (e: React.TouchEvent) => {
    if (!isMobileViewport()) return;
    startYRef.current = e.touches[0]?.clientY ?? null;
    setDragging(true);
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null) return;
    const delta = (e.touches[0]?.clientY ?? 0) - startYRef.current;
    setDragY(delta > 0 ? delta : 0);
  };
  const onTouchEnd = () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    setDragging(false);
    if (dragY > DISMISS_DISTANCE) {
      onOpenChange(false);
    }
    setDragY(0);
  };

  const closeLabel = t("previewModal.close");
  const fullscreenLabel = isFullscreen ? t("previewModal.exitFullscreen") : t("previewModal.fullscreen");

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AppDialogPortal>
        <AppDialogOverlay className="bg-[hsl(var(--overlay)/0.5)] backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          style={dragY > 0 ? { transform: `translateY(${dragY}px)`, transition: dragging ? "none" : undefined } : undefined}
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden bg-card text-card-foreground shadow-2xl outline-none duration-300",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            // Mobile: native bottom sheet
            "inset-x-0 bottom-0 top-[calc(env(safe-area-inset-top)+10px)] rounded-t-[22px] border-t border-border/60",
            "data-[state=closed]:slide-out-to-bottom-full data-[state=open]:slide-in-from-bottom-full",
            // Desktop: keep centered anchoring constant so Fullscreen smoothly zooms in/out
            "motion-reduce:transition-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:transition-[width,height,max-width,border-radius,border-color,box-shadow] sm:duration-300 sm:[transition-timing-function:cubic-bezier(0.22,1,0.36,1)]",
            "sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
            "sm:data-[state=open]:slide-in-from-left-1/2 sm:data-[state=open]:slide-in-from-top-[48%]",
            "sm:data-[state=closed]:slide-out-to-left-1/2 sm:data-[state=closed]:slide-out-to-top-[48%]",
            isFullscreen
              ? "sm:h-[100dvh] sm:w-[100vw] sm:max-w-[100vw] sm:rounded-none sm:border-0"
              : "sm:h-[90dvh] sm:w-[96vw] sm:max-w-[72rem] sm:rounded-2xl sm:border sm:border-border/80",
            className,
          )}
        >
          {/* Grab handle + header (swipe down to dismiss on mobile) */}
          <div
            className="shrink-0 touch-none border-b border-border/60 bg-card/95 backdrop-blur-xl sm:touch-auto"
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchEnd}
          >
            <div className="flex justify-center pb-1 pt-2 sm:hidden" aria-hidden="true">
              <span className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            </div>
            <div className="flex min-h-[var(--control-md)] items-center justify-between gap-2 px-3 pb-2.5 coarse:min-h-[var(--touch-target)] sm:px-5 sm:py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <DialogPrimitive.Title
                    title={title}
                    className="truncate text-[15px] font-semibold leading-tight text-foreground sm:text-base"
                  >
                    {title}
                  </DialogPrimitive.Title>
                  {badge}
                </div>
                <DialogPrimitive.Description className={cn("truncate text-xs text-muted-foreground", !subtitle && "sr-only")}>
                  {subtitle || title}
                </DialogPrimitive.Description>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {headerActions}
                {allowFullscreenToggle && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsFullscreen((prev) => !prev)}
                    title={fullscreenLabel}
                    aria-label={fullscreenLabel}
                    className="hidden h-[var(--control-md)] w-[var(--control-md)] rounded-xl px-0 sm:inline-flex md:w-auto md:gap-1.5 md:px-3"
                  >
                    {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    <span className="sr-only md:not-sr-only">{fullscreenLabel}</span>
                  </AppButton>
                )}
                <AppIconButton
                  bare
                  onClick={() => onOpenChange(false)}
                  label={closeLabel}
                  className="inline-flex h-[var(--control-md)] items-center justify-center rounded-xl px-2 text-[15px] font-semibold text-primary transition-colors hover:bg-primary/10 coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] sm:w-[var(--control-md)] sm:px-0 sm:text-muted-foreground sm:hover:bg-muted sm:hover:text-foreground"
                >
                  <span className="sm:hidden" aria-hidden="true">
                    {t("previewModal.done")}
                  </span>
                  <X className="hidden h-4 w-4 sm:block" aria-hidden="true" />
                </AppIconButton>
              </div>
            </div>
          </div>

          <div
            className={cn("min-h-0 flex-1 overflow-auto bg-muted/15 p-3 pb-[max(env(safe-area-inset-bottom),12px)] sm:p-5", bodyClassName)}
          >
            {children}
          </div>

          {footer && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-card/95 px-3 py-2.5 pb-[max(env(safe-area-inset-bottom),10px)] sm:px-5 sm:py-3">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </AppDialogPortal>
    </DialogPrimitive.Root>
  );
}
