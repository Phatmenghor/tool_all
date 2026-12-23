"use client";

/* Shows whatever the tool produced: text (with Tree / Table / Diff views when they make sense), a report, or a file. */
import { AlertTriangle, Check, Copy, Download, Eye, Loader2, Wand2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { AppAlert, AppAlertTitle, AppButton, AppDownloadMenu, AppToggleButton } from "@/components/custom";
import { DevResultView, STRUCTURED_REPORT_SLUGS } from "@/components/tools/dev-timestamp-assist";
import { FilePreviewModal, isPreviewableFile, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { KeyValueReport, reportStyleFor } from "@/components/tools/key-value-report";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { ClientToolOutput } from "@/tools/types";
import { lineDiff, outputKind, toTable, tryParseJson } from "../lib/json-views";
import { outputLabelOf } from "../lib/labels";
import { isSensitiveTool } from "../lib/sensitive";
import type { LayoutProps } from "../lib/types";
import { CodeView } from "../viewers/code-view";
import { DiffView } from "../viewers/diff-view";
import { FilePreview } from "../viewers/file-preview";
import { TableView } from "../viewers/table-view";
import { TreeView } from "../viewers/tree-view";
import { PaneButton, PaneFrame } from "./pane-frame";
import { SendMenu } from "./send-menu";

type View = string;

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

/** Returns the text of a result, or an empty string. */
export function resultText(o: ClientToolOutput | null): string {
  if (!o) return "";
  if (o.text !== undefined) return o.text;
  if (o.json) return JSON.stringify(o.json, null, 2);
  return "";
}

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
  const { tool } = detail;
  const { output, error, running, stale } = runner;
  const [chosen, setChosen] = useState<View | null>(null);
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState<FilePreviewTarget | null>(null);

  const text = output?.text;
  const hasText = text !== undefined && text !== "";
  const parsed = useMemo(() => (hasText ? tryParseJson(text!) : { ok: false as const }), [hasText, text]);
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
  const hasTree = parsed.ok && typeof parsed.value === "object" && parsed.value !== null;
  const views = useMemo(() => {
    const v: { id: View; label: string }[] = [];
    if (showReport) v.push({ id: "report", label: resultLabel });
    if (!showReport || hasText) v.push({ id: "result", label: showReport ? t("studio.view.raw") : resultLabel });
    if (hasTree) v.push({ id: "tree", label: t("studio.view.tree") });
    if (table) v.push({ id: "table", label: t("studio.view.table") });
    if (diff) v.push({ id: "diff", label: t("studio.view.diff") });
    for (const x of extraViews ?? []) {
      if (!hasText && !showReport) continue;
      if (x.first) v.unshift({ id: x.id, label: x.label });
      else v.push({ id: x.id, label: x.label });
    }
    return v;
  }, [resultLabel, showReport, hasText, hasTree, table, diff, t, extraViews]);

  // The visitor's pick wins while that view exists for this result; otherwise the first view (the report, when there is one).
  const preferred = defaultView && views.some((v) => v.id === defaultView) ? defaultView : views[0].id;
  const view = chosen && views.some((v) => v.id === chosen) ? chosen : preferred;
  const setView = setChosen;

  const copy = useCallback(async () => {
    const value = resultText(output);
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }, [output]);

  const openPreview = () => {
    if (!output) return;
    const blob = toBlob(output, output.file?.mime);
    const name = output.file?.name ?? engine.downloadFilename ?? `${tool.slug}.${parsed.ok ? "json" : "txt"}`;
    if (blob) setPreview({ file: blob, filename: name });
  };

  const reportStyle = useMemo(() => reportStyleFor(tool.slug), [tool.slug]);
  const useDevView =
    tool.catalogSlug === "developer-tools" && hasText && (STRUCTURED_REPORT_SLUGS.has(tool.slug) || tool.slug === "text-diff-checker");
  const fileOnly = Boolean(output?.file) && !hasText;
  const downloadName = output?.file?.name ?? engine.downloadFilename ?? `${tool.slug}.${parsed.ok ? "json" : "txt"}`;

  const actions = output ? (
    <>
      {(output.file ? isPreviewableFile(output.file.name) : Boolean(hasText || report)) && (
        <PaneButton icon={<Eye />} onClick={openPreview} testId="result-preview">
          {t("nUp.previewFile")}
        </PaneButton>
      )}
      {hasText && (
        <PaneButton icon={copied ? <Check /> : <Copy />} onClick={() => void copy()} testId="result-copy">
          {copied ? t("workspace.copied") : t("workspace.copy")}
        </PaneButton>
      )}
      {(hasText || report) && !isSensitiveTool(tool.slug, tool.catalogSlug) && (
        <SendMenu slug={tool.slug} text={resultText(output)} kind={outputKind(resultText(output))} />
      )}
      {fileOnly ? (
        <PaneButton
          icon={<Download />}
          testId="result-download"
          onClick={() => {
            const blob = toBlob(output);
            if (blob) {
              try {
                saveBlobAs(blob, downloadName);
              } catch {
                /* empty blob */
              }
            }
          }}
        >
          {t("workspace.download")}
        </PaneButton>
      ) : (
        <AppDownloadMenu
          text={resultText(output)}
          data={report}
          filename={downloadName}
          title={tool.name}
          size="sm"
          variant="ghost"
          iconOnlyMobile
          data-testid="result-download-menu"
        />
      )}
    </>
  ) : null;

  const tabs = views.length > 1 && (
    <div
      role="tablist"
      aria-label={t("studio.views")}
      className="flex shrink-0 items-center gap-0.5 border-b border-border/60 bg-muted/10 px-2"
    >
      {views.map((v) => (
        <AppToggleButton
          key={v.id}
          type="button"
          role="tab"
          active={view === v.id}
          onClick={() => setView(v.id)}
          data-testid={`view-tab-${v.id}`}
          className={cn(
            "h-8 border-b-2 px-3 text-xs font-medium outline-none transition-colors focus-visible:bg-muted motion-reduce:transition-none",
            view === v.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {v.label}
        </AppToggleButton>
      ))}
    </div>
  );

  let body: React.ReactNode;
  if (error && !output) {
    body = (
      <div className="p-3">
        <AppAlert variant="destructive" role="alert" data-testid="result-error">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle>{error}</AppAlertTitle>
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
  } else if (useDevView) {
    body = (
      <div className="h-full overflow-auto p-3">
        <DevResultView slug={tool.slug} text={text!} filename={output.file?.name} loading={running} sourceInput={sourceText || undefined} />
      </div>
    );
  } else if (report && showReport && view === "report") {
    body = (
      <div className="h-full overflow-auto p-3 sm:p-4" data-testid="result-report">
        {renderReport ? (
          renderReport(report)
        ) : (
          <KeyValueReport data={report} friendly={reportStyle.friendly} swatches={reportStyle.swatches} />
        )}
      </div>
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
          text={text!}
          language={shape.outputLanguage}
          aria-label={label ?? outputLabelOf(engine, locale, t)}
          data-testid="result-code"
        />
      );
  } else {
    body = <div className="p-6 text-center text-sm text-muted-foreground">{t("studio.empty.manual")}</div>;
  }

  return (
    <PaneFrame label={label ?? outputLabelOf(engine, locale, t)} actions={actions} testId="result-pane" hideHeader={hideHeader}>
      <div className="flex h-full min-h-0 flex-col">
        {output && tabs}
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
            className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-800 dark:text-amber-300"
          >
            {t("workspace.settingsChanged")}
          </p>
        )}
        <div className={cn("relative min-h-0 flex-1 transition-opacity motion-reduce:transition-none", running && output && "opacity-60")}>
          {body}
        </div>
      </div>
      <FilePreviewModal target={preview} onClose={() => setPreview(null)} />
    </PaneFrame>
  );
}
