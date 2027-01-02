"use client";

/* The frame every tool shares: a slim top bar, two resizable panes (tabs on a phone), a status bar and a Focus mode that fills the screen. */
import { ArrowLeft, Columns2, Maximize2, Rows2, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useCallback, useId, useRef, type ReactNode } from "react";
import { AppDialog, AppDialogContent, AppDialogTitle, AppIconButton, AppTabs } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { ToolTitle } from "@/components/site/tool-title";
import { useMobileResult, useResultInView } from "../hooks/use-mobile-result";
import { MOBILE_QUERY, useMediaQuery } from "../hooks/use-media-query";
import { useToolLayout } from "../state/hooks";
import { dataPlace } from "../lib/server-backed";
import { PaneButton } from "../panels/pane-button";
import { OptionsAside } from "./options-aside";
import { ResizablePanels } from "./resizable-panels";

/**
 * Height of the tool frame: a whole screen under the site header, and half a screen more when input and result are stacked,
 * so each keeps a usable height. On a phone the page header sits above it, so a compact frame stays shorter and its Run bar
 * is inside the first screen.
 */
export function workspaceFrameSize(compact: boolean, stacked = false): string {
  if (stacked) return "h-[calc(150dvh-var(--header-height))] min-h-[60rem]";
  const full = "h-[calc(100dvh-var(--header-height)-1.5rem)] min-h-[36rem]";
  return compact ? `${full} max-md:h-[min(30rem,calc(100dvh-17rem))] max-md:min-h-[19rem]` : full;
}

export type MobilePane = "input" | "output";

interface Props {
  slug: string;
  title: string;
  /** Right side of the top bar: summary chips and the Options button. */
  toolbar: ReactNode;
  input: ReactNode;
  output: ReactNode;
  /** A column of options to the right of the panes (wide screens). */
  options?: ReactNode;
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
  options,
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
  const focus = layout.focus;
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
  const stacked = layout.stacked && !mobile;
  const frameSize = workspaceFrameSize(Boolean(compact), stacked && !single);

  const tabbed = mobile && !single;
  const mobileTabs = tabbed && (
    <AppTabs
      look="segmented"
      className={focus ? "mx-2 my-1 flex shrink-0" : "flex min-w-0 flex-1"}
      tabClassName="h-auto min-h-11 min-w-0 flex-1 whitespace-normal break-words px-2 transition-none"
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
  );

  const node = (
    <section
      ref={shell}
      aria-label={title}
      data-testid="tool-workspace-shell"
      data-focus={focus ? "true" : "false"}
      className={cn(
        "flex min-h-0 scroll-mt-20 flex-col overflow-hidden border border-border bg-card text-card-foreground outline-none",
        focus ? "h-full border-0" : cn(frameSize, "rounded-2xl"),
        // a public tool page lets the frame out of the text column to the full width of the window
        !focus && !previewMode && "lg:mx-[calc(50%-50vw+1rem)]",
      )}
    >
      <header
        className={cn(
          "flex min-h-[var(--tool-header-height)] shrink-0 items-center gap-2 border-b border-border bg-toolbar px-2 py-1.5 sm:px-3",
          focus && "flex-wrap",
        )}
      >
        {focus ? (
          <AppIconButton ref={exit} label={t("studio.exitFocus")} onClick={exitFocus} data-testid="focus-exit">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </AppIconButton>
        ) : null}
        {/* The page header above already shows the name and the way back; Focus mode covers it, so repeat the name there. */}
        {focus && <ToolTitle title={title} as="h2" className="min-w-0 flex-1 text-sm font-medium" />}
        {/* Phone: Input | Result share the top row with settings and full screen (Focus mode keeps them on their own row). */}
        {!focus && mobileTabs}
        {!focus && !tabbed && (
          <span
            className={cn(
              "hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium sm:inline-flex",
              place === "device" ? "bg-success/10 text-success" : "bg-warning/10 text-warning",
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
            <AppIconButton
              label={t("studio.flip")}
              className="h-[var(--control-sm)] w-[var(--control-sm)]"
              onClick={() => setLayout({ stacked: !layout.stacked })}
              aria-pressed={layout.stacked}
              data-testid="flip-button"
            >
              {layout.stacked ? <Columns2 aria-hidden="true" /> : <Rows2 aria-hidden="true" />}
            </AppIconButton>
          )}
          {options && !mobile && !single && (
            <AppIconButton
              label={t(layout.optionsHidden ? "studio.showOptions" : "studio.hideOptions")}
              className="h-[var(--control-sm)] w-[var(--control-sm)]"
              onClick={() => setLayout({ optionsHidden: !layout.optionsHidden })}
              aria-expanded={!layout.optionsHidden}
              data-testid="options-toggle"
            >
              <SlidersHorizontal aria-hidden="true" />
            </AppIconButton>
          )}
          {!focus && (
            <PaneButton
              ref={opener}
              icon={<Maximize2 aria-hidden="true" />}
              onClick={() => setLayout({ focus: true })}
              aria-haspopup="dialog"
              aria-label={t("studio.focus")}
              title={t("studio.focus")}
              testId="focus-button"
            >
              {t("previewModal.fullscreen")}
            </PaneButton>
          )}
        </div>
      </header>

      {single ? (
        <div className="min-h-0 flex-1 overflow-hidden">{single}</div>
      ) : mobile ? (
        <>
          {focus && mobileTabs}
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
        <div className="flex min-h-0 flex-1">
          <ResizablePanels
            first={input}
            second={output}
            split={layout.split}
            onSplit={(split) => setLayout({ split })}
            stacked={stacked}
            label={t("studio.resize")}
          />
          {options && !layout.optionsHidden && (
            <OptionsAside
              label={t("studio.options")}
              resizeLabel={t("studio.resizeOptions")}
              width={layout.optionsWidth}
              onWidth={(optionsWidth) => setLayout({ optionsWidth })}
            >
              {options}
            </OptionsAside>
          )}
        </div>
      )}

      <footer
        className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-toolbar px-3 py-1.5 text-xs text-muted-foreground"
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
