"use client";

/* Pane frame with a thin header, plus the small action button used in pane headers. */
import { localizeCategoryText } from "@/i18n/category-text";
import { Ellipsis } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AppButton, AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/custom";

/** One pane: a thin header (label left, actions right) over its content. */
export function PaneFrame({
  label,
  actions,
  secondaryActions,
  children,
  className,
  testId,
  hideHeader,
}: {
  label: string;
  actions?: ReactNode;
  secondaryActions?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
  hideHeader?: boolean;
}) {
  const { t } = useOptionalI18n();
  const header = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);

  const hasSecondaryActions = Boolean(secondaryActions);
  useEffect(() => {
    const element = header.current;
    if (!hasSecondaryActions || !element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 420));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hideHeader, hasSecondaryActions]);

  const overflowLabel = t("studio.paneActions", { pane: label });
  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-editor", className)} data-testid={testId}>
      {!hideHeader && (
        <div
          ref={header}
          className="flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-border bg-toolbar px-2 py-1 [container-type:inline-size] sm:px-3"
        >
          <h3 className="min-w-0 break-words text-sm font-semibold text-heading">{localizeCategoryText(t, label)}</h3>
          {(actions || secondaryActions) && (
            <div className="flex max-w-[65%] flex-wrap items-center justify-end gap-0.5">
              {actions}
              {secondaryActions &&
                (narrow || overflowOpen ? (
                  <AppPopover open={overflowOpen} onOpenChange={setOverflowOpen}>
                    <AppPopoverTrigger asChild>
                      <PaneButton icon={<Ellipsis />} aria-label={overflowLabel} className="[&>span]:sr-only">
                        {overflowLabel}
                      </PaneButton>
                    </AppPopoverTrigger>
                    <AppPopoverContent
                      align="end"
                      aria-label={overflowLabel}
                      className="flex w-max max-w-[calc(100vw-2rem)] flex-col items-start gap-1 p-2 [&_button>span]:not-sr-only [&_button]:w-full [&_button]:justify-start"
                    >
                      {secondaryActions}
                    </AppPopoverContent>
                  </AppPopover>
                ) : (
                  <div className="flex flex-wrap justify-end gap-0.5">{secondaryActions}</div>
                ))}
            </div>
          )}
        </div>
      )}
      <div className="relative min-h-0 flex-1">{children}</div>
    </div>
  );
}

/** Small icon-and-label button used in pane headers. The label hides on narrow screens and in narrow panes, but stays for screen readers. */
export const PaneButton = forwardRef<
  HTMLButtonElement,
  { icon: ReactNode; children: ReactNode; testId?: string; pressed?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">
>(function PaneButton({ icon, children, testId, pressed, className, ...rest }, ref) {
  return (
    <AppButton
      bare
      ref={ref}
      type="button"
      aria-pressed={pressed}
      data-testid={testId}
      title={typeof children === "string" ? children : undefined}
      {...rest}
      className={cn(
        "inline-flex min-h-[var(--control-sm)] shrink-0 coarse:min-h-[var(--touch-target)] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-secondary-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-selected aria-pressed:text-selected-foreground motion-reduce:transition-none [&_svg]:h-4 [&_svg]:w-4",
        className,
      )}
    >
      {icon}
      <span className="sr-only sm:not-sr-only [@container(max-width:440px)]:sr-only">{children}</span>
    </AppButton>
  );
});
