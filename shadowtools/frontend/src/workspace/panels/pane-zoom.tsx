"use client";

/* Full screen for one pane. The same element is switched to a fixed layer, so the editor, its scroll and the result stay mounted. */
import { Expand, Shrink } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { PaneButton } from "./pane-button";

/** True inside a pane that already offers full screen, so panes nested in it do not add a second button. */
export const PaneZoomOwned = createContext(false);

/** Same z-index as portaled menus and dialogs, which come later in the document and so stay on top. */
export const PANE_ZOOMED_CLASS = "fixed inset-0 z-50 h-dvh w-auto";

const LAYERS = '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],[data-radix-popper-content-wrapper]';

export function usePaneZoom() {
  const [zoomed, setZoomed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toggle = useCallback(() => setZoomed((on) => !on), []);

  useEffect(() => {
    if (!zoomed) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Window capture runs before the Focus mode dialog's own Escape, so one press closes only the innermost view.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const layer = event.target instanceof Element ? event.target.closest(LAYERS) : null;
      if (layer && !layer.contains(ref.current)) return;
      event.preventDefault();
      event.stopPropagation();
      setZoomed(false);
      ref.current?.querySelector<HTMLElement>("[data-pane-zoom]")?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
    };
  }, [zoomed]);

  return { zoomed, toggle, ref };
}

export function PaneZoomButton({ label, zoomed, onToggle }: { label: string; zoomed: boolean; onToggle: () => void }) {
  const { t } = useOptionalI18n();
  const action = t(zoomed ? "previewModal.exitFullscreen" : "previewModal.fullscreen");
  return (
    <PaneButton
      icon={zoomed ? <Shrink /> : <Expand />}
      onClick={onToggle}
      aria-label={`${action}: ${label}`}
      title={action}
      testId="pane-zoom"
      data-pane-zoom=""
      className="[&>span]:!sr-only"
    >
      {action}
    </PaneButton>
  );
}

/** Full screen for a pane that has its own tab row instead of the usual header. */
export function PaneZoom({
  label,
  tabs,
  children,
  className,
  testId,
}: {
  label: string;
  tabs: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  const owned = useContext(PaneZoomOwned);
  const { zoomed, toggle, ref } = usePaneZoom();
  return (
    <div
      ref={ref}
      className={cn("flex h-full min-h-0 flex-col bg-background", className, zoomed && PANE_ZOOMED_CLASS)}
      data-testid={testId}
      data-result-pane
      data-zoomed={zoomed || undefined}
    >
      <div className="flex shrink-0 items-center gap-1 bg-toolbar pr-2">
        <div className="min-w-0 flex-1">{tabs}</div>
        {!owned && <PaneZoomButton label={label} zoomed={zoomed} onToggle={toggle} />}
      </div>
      <PaneZoomOwned.Provider value>{children}</PaneZoomOwned.Provider>
    </div>
  );
}
