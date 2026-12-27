"use client";

/* The frame every tool shares: a slim top bar, two resizable panes (tabs on a phone), a status bar and a Focus mode that fills the screen. */
import { ArrowLeft, Columns2, Maximize2, Rows2, ShieldCheck } from "lucide-react";
import { useCallback, useId, useRef, type ReactNode } from "react";
import { AppButton, AppDialog, AppDialogContent, AppDialogTitle, AppTabs } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { ToolTitle } from "@/components/site/tool-title";
import { useMobileResult, useResultInView } from "../hooks/use-mobile-result";
import { MOBILE_QUERY, useMediaQuery } from "../hooks/use-media-query";
import { useToolLayout } from "../state/hooks";
import { dataPlace } from "../lib/server-backed";
import { ResizablePanels } from "./resizable-panels";

export type MobilePane = "input" | "output";

interface Props {
  slug: string;
  title: string;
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
  completedResult?: unknown;
  compact?: boolean;
}

/** Two-pane shell: input and output side by side, or tabs on a phone. */
export function WorkspaceShell({
  slug,
  title,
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
  completedResult,
  compact,
}: Props) {
  const { t } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [layout, setLayout] = useToolLayout(slug);
  const focus = layout.focus && !previewMode;
  const place = dataPlace(slug);
  const exitFocus = useCallback(() => setLayout({ focus: false }), [setLayout]);
  const opener = useRef<HTMLButtonElement>(null);
  const exit = useRef<HTMLButtonElement>(null);
  const tabsId = useId();
  const shell = useResultInView(completedResult);
  const { panel, resultTab } = useMobileResult({
    mobile: mobile && !single,
    inputActive: mobilePane === "input",
    result: completedResult,
    onShowResult: () => onMobilePane("output"),
  });
  const frameSize = compact ? "h-[min(34rem,calc(100dvh-12rem))] min-h-[24rem]" : "h-[calc(100dvh-12rem)] min-h-[24rem]";

  const stacked = layout.stacked && !mobile;

  const node = (
    <section
      ref={shell}
      aria-label={title}
      data-testid="tool-workspace-shell"
      data-focus={focus ? "true" : "false"}
      className={cn(
        "flex min-h-0 scroll-mt-16 flex-col overflow-hidden border border-border/80 bg-card text-card-foreground outline-none",
        focus ? "h-full border-0" : cn(frameSize, "rounded-2xl shadow-sm"),
      )}
    >
      <header
        className={cn(
          "flex shrink-0 items-center gap-2 border-b border-border/70 bg-muted/30 px-2 py-1.5 sm:px-3",
          focus && "flex-wrap py-1",
        )}
      >
        {focus ? (
          <AppButton
            ref={exit}
            type="button"
            variant="ghost"
            size="sm"
            title={t("studio.exitFocus")}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            onClick={exitFocus}
            data-testid="focus-exit"
          >
            <span className="sr-only sm:not-sr-only">{t("studio.exitFocus")}</span>
          </AppButton>
        ) : null}
        {/* The page header above already shows the name and the way back; Focus mode covers it, so repeat the name there. */}
        {focus && <ToolTitle title={title} as="h2" className="flex-1 text-sm font-semibold" />}
        {!focus && (
          <span
            className={cn(
              "hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-flex",
              place === "device"
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-400",
            )}
            data-testid="on-device-pill"
            data-place={place}
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            {t(place === "server" ? "studio.onServer" : place === "maybe" ? "studio.mayUseServer" : "studio.onDevice")}
          </span>
        )}
        <div className={cn("ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1", focus && "basis-full lg:basis-auto")}>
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
              leftIcon={layout.stacked ? <Columns2 className="h-4 w-4" /> : <Rows2 className="h-4 w-4" />}
            >
              <span className="sr-only">{t("studio.flip")}</span>
            </AppButton>
          )}
          {!previewMode && !focus && (
            <AppButton
              ref={opener}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLayout({ focus: true })}
              aria-haspopup="dialog"
              title={t("studio.focus")}
              data-testid="focus-button"
              leftIcon={<Maximize2 className="h-4 w-4" />}
            >
              <span className="sr-only">{t("studio.focus")}</span>
            </AppButton>
          )}
        </div>
      </header>

      {single ? (
        <div className="min-h-0 flex-1 overflow-hidden">{single}</div>
      ) : mobile ? (
        <>
          <AppTabs
            look="segmented"
            className="mx-2 my-1 flex shrink-0"
            tabClassName="h-auto min-h-11 min-w-0 flex-1 whitespace-normal break-words"
            aria-label={title}
            value={mobilePane}
            onValueChange={onMobilePane}
            items={(["input", "output"] as const).map((p) => ({
              value: p,
              ref: p === "output" ? resultTab : undefined,
              label: p === "input" ? inputLabel : outputLabel,
              id: `${tabsId}-${p}`,
              controls: `${tabsId}-panel`,
              "data-testid": `mobile-tab-${p}`,
            }))}
          />
          <div
            ref={panel}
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
        className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/70 bg-muted/30 px-3 py-1 text-xs text-muted-foreground"
        data-testid="status-bar"
      >
        {status}
      </footer>
    </section>
  );

  return (
    <AppDialog
      open={focus}
      onOpenChange={(open) => {
        if (!open) exitFocus();
      }}
    >
      {focus ? (
        <>
          <div aria-hidden="true" className={frameSize} />
          <AppDialogContent
            hideCloseButton
            aria-describedby={undefined}
            className="inset-0 block h-dvh max-w-none translate-x-0 translate-y-0 rounded-none border-0 p-0 data-[state=closed]:animate-none data-[state=open]:animate-none"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              exit.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus();
            }}
          >
            <AppDialogTitle className="sr-only">{title}</AppDialogTitle>
            {node}
          </AppDialogContent>
        </>
      ) : (
        node
      )}
    </AppDialog>
  );
}
