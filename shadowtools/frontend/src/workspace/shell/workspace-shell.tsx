"use client";

/* The frame every tool shares: a slim top bar, two resizable panes (tabs on a phone), a status bar and a Focus mode that fills the screen. */
import { ArrowLeft, Columns2, Maximize2, Minimize2, Rows2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AppButton, AppToggleButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useFullscreenOverlay } from "@/hooks/use-fullscreen-overlay";
import { cn } from "@/lib/utils";
import { MOBILE_QUERY, useMediaQuery } from "../hooks/use-media-query";
import { useToolLayout } from "../state/hooks";
import { ResizablePanels } from "./resizable-panels";

export type MobilePane = "input" | "output";

interface Props {
  slug: string;
  title: string;
  backHref?: string;
  /** Right side of the top bar: summary chips and the Options button. */
  toolbar: ReactNode;
  input: ReactNode;
  output: ReactNode;
  inputLabel: string;
  outputLabel: string;
  status: ReactNode;
  /** On a phone, which pane to show first. */
  mobilePane: MobilePane;
  onMobilePane: (p: MobilePane) => void;
  /** The workspace shows its own file panels instead of two code panes (no divider). */
  single?: ReactNode;
  previewMode?: boolean;
}

/** Two-pane shell: input and output side by side, or tabs on a phone. */
export function WorkspaceShell({
  slug,
  title,
  backHref,
  toolbar,
  input,
  output,
  inputLabel,
  outputLabel,
  status,
  mobilePane,
  onMobilePane,
  single,
  previewMode,
}: Props) {
  const { t } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [layout, setLayout] = useToolLayout(slug);
  const focus = layout.focus;
  const exitFocus = useCallback(() => setLayout({ focus: false }), [setLayout]);
  useFullscreenOverlay(focus && !previewMode, exitFocus);
  const root = useRef<HTMLElement>(null);
  const tabsId = useId();

  // Focus mode puts keyboard focus inside the workspace and returns it afterwards.
  const wasFocus = useRef(false);
  useEffect(() => {
    if (focus && !wasFocus.current) root.current?.focus();
    wasFocus.current = focus;
  }, [focus]);

  const stacked = layout.stacked && !mobile;

  const node = (
    <section
      ref={root}
      tabIndex={-1}
      aria-label={title}
      data-testid="tool-workspace-shell"
      data-focus={focus ? "true" : "false"}
      className={cn(
        "flex min-h-0 scroll-mt-16 flex-col overflow-hidden border border-border/80 bg-card text-card-foreground outline-none",
        focus && !previewMode ? "fixed inset-0 z-50 rounded-none border-0" : "h-[calc(100dvh-5rem)] min-h-[520px] rounded-2xl shadow-sm",
      )}
    >
      <header className={cn("flex shrink-0 items-center gap-2 border-b border-border/70 bg-muted/30 px-2 py-1.5 sm:px-3", focus && "py-1")}>
        {focus ? (
          <AppButton
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={exitFocus}
            data-testid="focus-exit"
          >
            {t("studio.exitFocus")}
          </AppButton>
        ) : (
          backHref && (
            <Link
              href={backHref}
              aria-label={t("studio.back")}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
          )
        )}
        {!focus && <h2 className="min-w-0 truncate text-sm font-semibold max-sm:flex-1">{title}</h2>}
        {!focus && (
          <span
            className="hidden shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 sm:inline-flex"
            data-testid="on-device-pill"
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            {t("studio.onDevice")}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {toolbar}
          {!mobile && !single && (
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLayout({ stacked: !layout.stacked })}
              aria-pressed={layout.stacked}
              title={t("studio.flip")}
              data-testid="flip-button"
              leftIcon={layout.stacked ? <Columns2 className="h-3.5 w-3.5" /> : <Rows2 className="h-3.5 w-3.5" />}
            >
              <span className="sr-only xl:not-sr-only">{t("studio.flip")}</span>
            </AppButton>
          )}
          <AppButton
            type="button"
            variant={focus ? "soft" : "ghost"}
            size="sm"
            onClick={() => setLayout({ focus: !focus })}
            aria-pressed={focus}
            title={focus ? t("studio.exitFocus") : t("studio.focus")}
            data-testid="focus-button"
            leftIcon={focus ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          >
            <span className="sr-only xl:not-sr-only">{focus ? t("studio.exitFocus") : t("studio.focus")}</span>
          </AppButton>
        </div>
      </header>

      {single ? (
        <div className="min-h-0 flex-1 overflow-hidden">{single}</div>
      ) : mobile ? (
        <>
          <div role="tablist" aria-label={title} className="flex shrink-0 border-b border-border/70 bg-muted/20">
            {(["input", "output"] as const).map((p) => (
              <AppToggleButton
                key={p}
                type="button"
                role="tab"
                id={`${tabsId}-${p}`}
                active={mobilePane === p}
                aria-controls={`${tabsId}-panel`}
                onClick={() => onMobilePane(p)}
                data-testid={`mobile-tab-${p}`}
                className={cn(
                  "flex-1 border-b-2 px-3 py-2.5 text-sm font-medium outline-none transition-colors focus-visible:bg-muted motion-reduce:transition-none",
                  mobilePane === p ? "border-primary text-primary" : "border-transparent text-muted-foreground",
                )}
              >
                {p === "input" ? inputLabel : outputLabel}
              </AppToggleButton>
            ))}
          </div>
          <div
            role="tabpanel"
            id={`${tabsId}-panel`}
            aria-labelledby={`${tabsId}-${mobilePane}`}
            className="min-h-0 flex-1 overflow-hidden"
          >
            {mobilePane === "input" ? input : output}
          </div>
        </>
      ) : (
        <ResizablePanels
          first={input}
          second={output}
          split={layout.split}
          onSplit={(split) => setLayout({ split })}
          stacked={stacked}
          label={t("studio.resize")}
        />
      )}

      <footer
        className="flex shrink-0 items-center gap-3 border-t border-border/70 bg-muted/30 px-3 py-1 text-xs text-muted-foreground"
        data-testid="status-bar"
        aria-live="polite"
      >
        {status}
      </footer>
    </section>
  );

  // Focus mode is lifted to <body> so no transformed ancestor can offset the full-screen layer; a spacer keeps the page from jumping.
  if (focus && !previewMode && typeof document !== "undefined") {
    return (
      <>
        <div aria-hidden="true" className="h-[calc(100dvh-5rem)] min-h-[520px]" />
        {createPortal(node, document.body)}
      </>
    );
  }
  return node;
}
