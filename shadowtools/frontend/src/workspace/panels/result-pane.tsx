"use client";

/* Shows whatever the tool produced: text (with Tree / Table / Diff views when they make sense), a report, or a file. */
import { copyText } from "@/components/shared/common/copy-text";
import { AlertTriangle, Braces, Check, Copy, Download, Loader2, Minimize2, Wand2 } from "lucide-react";
import { useCallback, useId, useMemo, useState } from "react";
import { AppAlert, AppAlertTitle, AppDownloadMenu, AppTabPanels, AppTabs } from "@/components/custom";
import { DevResultView, STRUCTURED_REPORT_SLUGS } from "@/components/tools/dev-timestamp-assist";
import { KeyValueReport, reportStyleFor } from "@/components/tools/key-value-report";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { showToast } from "@/components/shared/common/show-toast";
import { cn } from "@/lib/utils";
import type { ClientToolOutput } from "@/tools/types";
import { compactJsonText, formatJsonText, keepsLayout } from "../lib/auto-format";
import { lineDiff, toTable, tryParseJson } from "../lib/json-views";
import { outputLabelOf } from "../lib/labels";
import { resultText } from "../lib/send-to";
import type { LayoutProps } from "../lib/types";
import { CodeView } from "../viewers/code-view";
import { DiffView } from "../viewers/diff-view";
import { FilePreview } from "../viewers/file-preview";
import { markdownToHtml } from "../lib/markdown-preview";
import { TableView } from "../viewers/table-view";
import { TreeView } from "../viewers/tree-view";
import { PaneButton, PaneFrame } from "./pane-frame";

type View = string;

/** Cron visual tools return a small HTML report (table, SVG chart). It is drawn in a script-less sandbox; the source stays under Raw. */
const PREVIEW_STYLE =
  "<style>body{font:14px system-ui,sans-serif;margin:12px}table{border-collapse:collapse}th,td{border:1px solid;padding:4px 8px;text-align:left}figure{margin:0;overflow-x:auto}svg{max-width:100%;height:auto}pre{overflow-x:auto;padding:8px;background:#f4f4f5}code{font-family:ui-monospace,monospace}</style>";

/** A family-supplied view of the same result (for example a tree of the input JSON). Shown as one more tab. */
export interface ExtraView {
  id: string;
  label: string;
  render: () => React.ReactNode;
  /** Put the tab before the built-in ones. */
  first?: boolean;
}

const toBlob = (o: ClientToolOutput, fallbackMime = "text/plain;charset=utf-8"): Blob | null => {
  if (o.file) return o.file.content instanceof Blob ? o.file.content : new Blob([o.file.content], { type: o.file.mime });
  if (o.text !== undefined) return new Blob([o.text], { type: fallbackMime });
  return null;
};

/** `renderReport` lets a family draw the structured report (cards, swatches, tables) in place of the generic key/value list; everything else (tabs, copy, download, send-to) stays shared. */
export function ResultPane({
  detail,
  engine,
  shape,
  session,
  runner,
  label,
  hideHeader,
  extraViews,
  defaultView,
  renderReport,
}: LayoutProps & {
  label?: string;
  hideHeader?: boolean;
  extraViews?: ExtraView[];
  defaultView?: string;
  renderReport?: (data: Record<string, unknown>) => React.ReactNode;
}) {
  const { t, locale } = useOptionalI18n();
  const tabsId = useId();
  const { tool } = detail;
  const { output, error, running, stale } = runner;
  const [chosen, setChosen] = useState<View | null>(null);
  const [copied, setCopied] = useState(false);
  // null until the visitor presses Format or Minify
  const [layout, setLayout] = useState<"format" | "minify" | null>(null);

  const text = output?.text;
  // An image result with a report (size, source…) still has to show the picture, not only the numbers.
  const image = useMemo(() => (output?.file?.mime.startsWith("image/") && !output.text ? toBlob(output) : null), [output]);
  const hasText = text !== undefined && text !== "";
  const parsed = useMemo(() => (hasText ? tryParseJson(text!) : { ok: false as const }), [hasText, text]);
  // One-line JSON (a minifier or canonicalizer) can be read indented; Copy and Download keep the exact result.
  const indented = useMemo(() => (hasText && !text!.trim().includes("\n") ? formatJsonText(text!) : text), [hasText, text]);
  // A curl command is written over several lines; it can also be read as one.
  const isCurl = hasText && text!.startsWith("curl ");
  // shown indented at once, except where the one-line form is the point (a minifier)
  const shown =
    layout === "format"
      ? formatJsonText(text ?? "")
      : layout === "minify"
        ? isCurl
          ? text!.replace(/ \\\n\s*/g, " ")
          : compactJsonText(text ?? "")
        : keepsLayout(detail.tool.slug)
          ? text
          : indented;
  const table = useMemo(() => (parsed.ok ? toTable(parsed.value) : null), [parsed]);
  const sourceText = shape.inputs[0] ? session.inputText(shape.inputs[0].id) : "";
  const diff = useMemo(() => {
    if (!hasText || !sourceText || sourceText === text || shape.inputs.length === 0) return null;
    // Diff only makes sense when the result is the same kind of text as the input (a formatter, cleaner, converter within one format).
    if (shape.inputLanguage !== shape.outputLanguage) return null;
    return lineDiff(sourceText, text!);
  }, [hasText, shape.inputLanguage, shape.outputLanguage, shape.inputs.length, sourceText, text]);

  const resultLabel = label ?? outputLabelOf(engine, locale, t);
  const report = output?.json ?? null;
  const showReport = Boolean(report);
  // "cron-tools" is the subcategory of Developer Tools, so the category alone never matches in the running site.
  const cronTool = tool.categorySlug === "cron-tools" || tool.subcategorySlug === "cron-tools";
  const outputMime = output?.file?.mime;
  // A Markdown report is drawn for every tool except those whose job is to edit Markdown text (the source is the answer there).
  const markdownPage =
    outputMime === "text/markdown" && hasText && shape.outputLanguage !== "markdown" && shape.inputLanguage !== "markdown";
  const htmlPage = (cronTool && outputMime === "text/html" && hasText) || markdownPage;
  const hasTree = parsed.ok && typeof parsed.value === "object" && parsed.value !== null;
  const views = useMemo(() => {
    const v: { id: View; label: string }[] = [];
    if (showReport) v.push({ id: "report", label: resultLabel });
    if (htmlPage) v.push({ id: "preview", label: t("filews.preview") });
    if (!showReport || hasText) v.push({ id: "result", label: showReport || htmlPage ? t("studio.view.raw") : resultLabel });
    if (hasTree) v.push({ id: "tree", label: t("studio.view.tree") });
    if (table) v.push({ id: "table", label: t("studio.view.table") });
    if (diff) v.push({ id: "diff", label: t("studio.view.diff") });
    for (const x of extraViews ?? []) {
      if (!hasText && !showReport) continue;
      if (x.first) v.unshift({ id: x.id, label: x.label });
      else v.push({ id: x.id, label: x.label });
    }
    return v;
  }, [resultLabel, showReport, htmlPage, hasText, hasTree, table, diff, t, extraViews]);

  // The visitor's pick wins while that view exists for this result; otherwise the first view (the report, when there is one).
  const preferred = defaultView && views.some((v) => v.id === defaultView) ? defaultView : views[0].id;
  const view = chosen && views.some((v) => v.id === chosen) ? chosen : preferred;
  const setView = setChosen;

  const copy = useCallback(async () => {
    // the exact result, unless the visitor asked for another layout
    const value = layout && hasText ? shown! : resultText(output);
    if (!value) return;
    if (!(await copyText(value))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }, [output, layout, hasText, shown]);

  const reportStyle = useMemo(() => reportStyleFor(tool.slug), [tool.slug]);
  const useDevView =
    tool.categorySlug === "developer-tools" && hasText && (STRUCTURED_REPORT_SLUGS.has(tool.slug) || tool.slug === "text-diff-checker");
  const fileOnly = Boolean(output?.file) && !hasText;
  const downloadName = output?.file?.name ?? engine.downloadFilename ?? `${tool.slug}.${parsed.ok ? "json" : "txt"}`;

  const canCopy = hasText || Boolean(report && !fileOnly);
  const downloadFile = () => {
    const blob = output && toBlob(output);
    if (!blob) return;
    try {
      saveBlobAs(blob, downloadName);
    } catch (failed) {
      showToast.error(failed instanceof Error ? failed.message : t("studio.copyFailed"));
    }
  };
  // Buttons that do not apply yet stay in place, greyed out; their test ids say so.
  const primaryAction = fileOnly ? (
    <PaneButton icon={<Download />} testId="result-download" onClick={downloadFile}>
      {t("workspace.download")}
    </PaneButton>
  ) : (
    <PaneButton
      icon={copied ? <Check /> : <Copy />}
      onClick={() => void copy()}
      disabled={!canCopy}
      testId={canCopy ? "result-copy" : "result-copy-off"}
    >
      {copied ? t("workspace.copied") : t("workspace.copy")}
    </PaneButton>
  );
  const canLayout = view === "result" && (isCurl || (hasText && parsed.ok));
  const layoutActions = (shape.outputLanguage === "json" || canLayout) && (
    <>
      <PaneButton
        icon={<Braces />}
        onClick={() => setLayout("format")}
        disabled={!canLayout}
        testId={canLayout ? "result-format" : "result-format-off"}
      >
        {t("studio.format")}
      </PaneButton>
      <PaneButton
        icon={<Minimize2 />}
        onClick={() => setLayout("minify")}
        disabled={!canLayout}
        testId={canLayout ? "result-minify" : "result-minify-off"}
      >
        {t("studio.minify")}
      </PaneButton>
    </>
  );
  const downloadAction = fileOnly ? null : output && canCopy ? (
    <AppDownloadMenu
      text={resultText(output)}
      data={report}
      filename={downloadName}
      title={tool.name}
      size="sm"
      variant="ghost"
      iconOnlyMobile
      className="[@container(max-width:54rem)]:[&>span]:sr-only"
      data-testid="result-download-menu"
    />
  ) : (
    <PaneButton icon={<Download />} disabled testId="result-download-off">
      {t("workspace.download")}
    </PaneButton>
  );

  const hasTabs = Boolean(output) && views.length > 1;
  const tabs = hasTabs && (
    <AppTabs
      look="underline"
      panelIdPrefix={tabsId}
      aria-label={t("studio.views")}
      value={view}
      onValueChange={setView}
      items={views.map((v) => ({ value: v.id, label: v.label, "data-testid": `view-tab-${v.id}` }))}
    />
  );

  let body: React.ReactNode;
  if (error && !output) {
    body = (
      <div className="max-h-full overflow-auto p-3">
        <AppAlert variant="destructive" role="alert" data-testid="result-error">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle className="[overflow-wrap:anywhere]">{error}</AppAlertTitle>
        </AppAlert>
      </div>
    );
  } else if (!output) {
    body = (
      <div
        className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground"
        data-testid="result-empty"
      >
        {running ? (
          <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Wand2 className="h-6 w-6 opacity-50" aria-hidden="true" />
        )}
        <p className="max-w-xs text-sm">
          {running ? t("workspace.processing") : t(shape.live ? "studio.empty.live" : "studio.empty.manual")}
        </p>
      </div>
    );
  } else if (extraViews?.some((x) => x.id === view)) {
    body = extraViews.find((x) => x.id === view)!.render();
  } else if (
    view === "result" &&
    hasText &&
    ["password-generator", "uuid-generator"].includes(tool.slug) &&
    !output.text?.trimEnd().includes("\n")
  ) {
    body = (
      <div className="grid min-h-full place-items-center p-3">
        <p className="max-w-full select-all rounded-2xl border border-border bg-card p-4 font-mono text-lg text-foreground [overflow-wrap:anywhere]">
          {output.text?.trimEnd()}
        </p>
      </div>
    );
  } else if (useDevView && view === preferred) {
    body = (
      <div className="h-full overflow-auto p-3">
        <DevResultView slug={tool.slug} text={text!} filename={output.file?.name} loading={running} sourceInput={sourceText || undefined} />
      </div>
    );
  } else if (report && showReport && view === "report") {
    body = (
      <div className="h-full overflow-auto p-3 sm:p-4" data-testid="result-report">
        {image && output.file && (
          <FilePreview blob={image} name={output.file.name} mime={output.file.mime} className="mb-3 h-72 shrink-0 rounded-lg" />
        )}
        {renderReport ? (
          renderReport(report)
        ) : (
          <KeyValueReport data={report} friendly={reportStyle.friendly} swatches={reportStyle.swatches} />
        )}
      </div>
    );
  } else if (htmlPage && view === "preview") {
    body = (
      <iframe
        title={t("filews.preview")}
        sandbox=""
        srcDoc={PREVIEW_STYLE + (markdownPage ? markdownToHtml(text!) : text)}
        className="h-full min-h-72 w-full border-0 bg-white"
        data-testid="html-preview"
      />
    );
  } else if (fileOnly && output.file) {
    const blob = toBlob(output)!;
    body = <FilePreview blob={blob} name={output.file.name} mime={output.file.mime} />;
  } else if (hasText) {
    body =
      view === "tree" && parsed.ok ? (
        <TreeView value={parsed.value} />
      ) : view === "table" && table ? (
        <TableView data={table} />
      ) : view === "diff" && diff ? (
        <DiffView lines={diff} />
      ) : (
        <CodeView
          text={shown!}
          language={shape.outputLanguage}
          aria-label={label ?? outputLabelOf(engine, locale, t)}
          data-testid="result-code"
        />
      );
  } else {
    body = <div className="p-6 text-center text-sm text-muted-foreground">{t("studio.empty.manual")}</div>;
  }

  return (
    <PaneFrame
      label={label ?? outputLabelOf(engine, locale, t)}
      actions={primaryAction}
      secondaryActions={
        <>
          {layoutActions}
          {downloadAction}
        </>
      }
      testId="result-pane"
      hideHeader={hideHeader}
    >
      <div className="flex h-full min-h-0 flex-col">
        {tabs}
        {error && output && (
          <p
            role="alert"
            className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive"
          >
            {error}
          </p>
        )}
        {stale && output && !running && (
          <p
            role="status"
            data-testid="stale-result-banner"
            className="shrink-0 border-b border-warning/30 bg-warning/10 px-3 py-1 text-xs font-medium text-warning"
          >
            {t("workspace.settingsChanged")}
          </p>
        )}
        <div
          className={cn(
            "relative flex min-h-0 flex-1 flex-col transition-opacity motion-reduce:transition-none",
            running && output && "opacity-60",
          )}
        >
          {hasTabs ? (
            <AppTabPanels idPrefix={tabsId} values={views.map((v) => v.id)} activeValue={view} className="relative min-h-0 flex-1">
              {body}
            </AppTabPanels>
          ) : (
            body
          )}
        </div>
      </div>
    </PaneFrame>
  );
}
