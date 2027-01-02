"use client";

/* Pane frame: one header (title left, actions and full screen right) over its content. */
import { localizeCategoryText } from "@/i18n/category-text";
import { EllipsisVertical } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/custom";
import { PaneButton } from "./pane-button";
import { PANE_ZOOMED_CLASS, PaneZoomButton, PaneZoomOwned, usePaneZoom } from "./pane-zoom";

export { PaneButton };

/** One pane: a thin header (label left, actions right) over its content, with a full-screen toggle. */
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
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 480));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hideHeader, hasSecondaryActions]);

  const overflowLabel = t("studio.paneActions", { pane: label });
  const title = localizeCategoryText(t, label);
  const owned = useContext(PaneZoomOwned);
  const zoom = usePaneZoom();
  const canZoom = !owned && !hideHeader;
  const zoomed = canZoom && zoom.zoomed;
  return (
    <div
      ref={zoom.ref}
      className={cn("flex h-full min-h-0 flex-col bg-editor", className, zoomed && PANE_ZOOMED_CLASS)}
      data-testid={testId}
      data-zoomed={zoomed || undefined}
    >
      {!hideHeader && (
        <div
          ref={header}
          className="flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-border bg-toolbar px-2 py-1 [container-type:inline-size] sm:px-3"
        >
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-heading" title={title}>
            {title}
          </h3>
          {(actions || secondaryActions || canZoom) && (
            <div className="flex shrink-0 items-center justify-end gap-0.5">
              {actions}
              {secondaryActions &&
                (narrow || overflowOpen ? (
                  <AppPopover open={overflowOpen} onOpenChange={setOverflowOpen}>
                    <AppPopoverTrigger asChild>
                      <PaneButton icon={<EllipsisVertical />} aria-label={overflowLabel} className="[&>span]:sr-only">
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
                  // icons only until the header has room for every label
                  <div className="flex justify-end gap-0.5 [@container(max-width:54rem)]:[&_button>span]:sr-only">{secondaryActions}</div>
                ))}
              {canZoom && <PaneZoomButton label={title} zoomed={zoomed} onToggle={zoom.toggle} />}
            </div>
          )}
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <PaneZoomOwned.Provider value={owned || !hideHeader}>{children}</PaneZoomOwned.Provider>
      </div>
    </div>
  );
}
