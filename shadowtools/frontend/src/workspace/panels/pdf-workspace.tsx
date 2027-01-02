"use client";

/* The full-screen workspace of the PDF tools (and Word / Excel / PowerPoint to PDF).
 * Left: files, their passwords, settings and Run. Right: Pages (a thumbnail grid you can pick from, reorder or just look at, and a large page) and Result.
 * Every engine is the same one the previous page used, so output is identical. */
import { localizeCategoryText } from "@/i18n/category-text";
import { AlertTriangle, ArrowDown, ArrowUp, Eye, FileText, Loader2, LockOpen, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { AppAlert, AppAlertTitle, AppButton, AppFileInput, AppTabPanels, AppTabs } from "@/components/custom";
import { RunStatusAnnouncement } from "./status-content";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { AdminTestFilesModal } from "@/components/tools/admin-test-files-modal";
import { formatBytes } from "@/components/tools/file-dropzone";
import { FilePreviewModal, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { PdfPasswordCard } from "@/components/tools/pdf/pdf-password-card";
import { SignEditor } from "@/components/tools/pdf/sign-editor";
import { SplitPlanner, planSplit } from "@/components/tools/pdf/split-planner";
import { PageNumberLivePreview, WatermarkLivePreview } from "@/components/tools/pdf/tool-live-previews";
import { FileTypeTile, UploadDropArea } from "@/components/tools/upload-drop-area";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { MigratedPdfToolConfig } from "@/tools/pdf";
import { parsePageSelection } from "@/tools/pdf/pdf-shared";
import { usePdfBatch } from "../hooks/use-pdf-batch";
import type { LayoutProps } from "../lib/types";
import { WorkspaceShell, type MobilePane } from "../shell/workspace-shell";
import { PagesBigPreview } from "../viewers/pages-big-preview";
import { PagesFilesGrid } from "../viewers/pages-files-grid";
import { PagesPicker, type PagesPickerFile } from "../viewers/pages-picker";
import { PaneFrame } from "./pane-frame";
import { PaneZoom } from "./pane-zoom";
import { PHONE_PRIMARY_ACTION } from "./run-bar";
import { PdfOptionsPanel } from "./pdf-options-panel";
import { PdfResultsPanel } from "./pdf-results-panel";

type PagesView = "select" | "order" | "files" | "split" | "watermark" | "pagenum" | "sign" | "look";

/** What the Pages tab shows for a tool. */
function pagesViewOf(cfg: MigratedPdfToolConfig): PagesView {
  if (cfg.pagePicker) return cfg.pagePicker.mode;
  if (cfg.needsSplitPlanner) return "split";
  if (cfg.needsWatermarkStyles) return "watermark";
  if (cfg.needsPageNumberPreview) return "pagenum";
  if (cfg.needsSignature) return "sign";
  if (cfg.reorderable) return "files";
  return "look";
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Workspace for PDF tools: file list, page picker, options and results. */
export function PdfWorkspace(props: LayoutProps) {
  const { detail, previewMode } = props;
  const { t, locale } = useOptionalI18n();
  const slug = detail.tool.engineCode || detail.tool.slug;
  const b = usePdfBatch(slug);
  const { config } = b;
  const submitLabel = locale === "kh" ? t("tool.runTool") : config.submitLabel;
  const [mobilePane, setMobilePane] = useState<MobilePane>("input");
  const tabsId = useId();
  const submitHintId = useId();
  const [pageView, setPageView] = useState<{ results: typeof b.results; tab: "pages" | "result" }>();
  const tab = pageView?.results === b.results ? pageView.tab : b.results.length ? "result" : "pages";
  const [fileIndex, setFileIndex] = useState(0);
  const [page, setPage] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [testPickerOpen, setTestPickerOpen] = useState(false);
  const [viewFile, setViewFile] = useState<FilePreviewTarget | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [rightRef, rightWidth] = useWidth<HTMLDivElement>();

  const items: PagesPickerFile[] = useMemo(
    () => b.validItems.map((q) => ({ id: q.id, name: q.file.name, file: q.file, pageCount: q.pageCount ?? 0, password: q.password })),
    [b.validItems],
  );
  const safeIndex = Math.min(fileIndex, Math.max(0, b.validItems.length - 1));
  const cur = items[safeIndex] ?? null;
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
  useEffect(() => setPage((p) => Math.min(Math.max(1, p), Math.max(1, cur?.pageCount ?? 1))), [cur?.pageCount, cur?.id]);

  if (!config) return null;
  const view = pagesViewOf(config);
  const v = b.effectiveValues;
  const rotation = slug === "rotate-pdf" ? Number(v.angle ?? 90) : 0;
  const pickSpec = config.pagePicker?.mode === "select" ? String(v[config.pagePicker.key] ?? "").trim() : "";
  /** Does the live preview turn this page? (Rotate: the picked pages, or all of them when none is picked.) */
  const turns = (n: number) => {
    if (!rotation) return false;
    if (!pickSpec) return Boolean(config.pagePicker?.blankMeansAll);
    try {
      return parsePageSelection(pickSpec, cur?.pageCount ?? 0).includes(n - 1);
    } catch {
      return false;
    }
  };
  const groups = view === "split" && cur ? planSplit(v, cur.pageCount) : null;
  const sources = b.queue.map((q) => ({ name: q.file.name, size: q.file.size }));
  const wide = rightWidth >= 640;
  const kindOfInput = config.inputKind === "pdf" ? "pdf" : "image";
  const isOffice = /\.(docx|xlsx|pptx)/i.test(config.accept);

  const openPicker = () => (previewMode ? setTestPickerOpen(true) : fileInput.current?.click());
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!b.busy && e.dataTransfer?.files?.length) void b.addFiles(Array.from(e.dataTransfer.files));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === "Enter" || e.key === " ") && !b.busy) {
      e.preventDefault();
      openPicker();
    }
  };
  const stampFiles = b.validItems.map((q) => ({ id: q.id, name: q.file.name, file: q.file, pageCount: q.pageCount ?? 1 }));

  const hint =
    b.lockedCount > 0
      ? t("pdfMeta.enterPasswordToContinue", { count: b.lockedCount })
      : b.inspecting
        ? t("nUp.reading")
        : (b.reason ?? (b.validItems.length > 0 ? t("pdfws.readyOnDevice", { count: b.validItems.length }) : ""));

  /* ---------------- left: files, settings, run ---------------- */
  const input = (
    <PaneFrame label={t("studio.files")} testId="file-pane">
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
          <UploadDropArea
            title={localizeCategoryText(t, config.dropPrompt)}
            cta={b.maxFiles > 1 ? t("workspace.chooseFilesBtn") : t("workspace.chooseFileBtn")}
            ariaLabel={localizeCategoryText(t, config.dropPrompt)}
            hint={localizeCategoryText(t, config.dropHint)}
            hintId={`${slug}-hint`}
            compact={b.queue.length > 0}
            compactTitle={b.maxFiles > 1 ? t("workspace.addMoreFiles") : t("workspace.replaceFile")}
            dragging={dragging}
            disabled={b.busy}
            onOpen={openPicker}
            onKeyDown={onKey}
            onDragOver={(e) => {
              e.preventDefault();
              if (!b.busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            testId="batch-pdf-dropzone"
          >
            <AppFileInput
              ref={fileInput}
              data-testid="batch-pdf-file-input"
              accept={config.accept}
              multiple={b.maxFiles > 1}
              disabled={b.busy}
              tabIndex={-1}
              onFiles={(files) => void b.addFiles(files)}
            />
          </UploadDropArea>
          {previewMode && (
            <AdminTestFilesModal
              open={testPickerOpen}
              onOpenChange={setTestPickerOpen}
              categorySlug={detail.tool.categorySlug}
              toolSlug={detail.tool.slug}
              toolName={detail.tool.name}
              accept={config.accept
                .split(",")
                .map((a) => a.trim().toLowerCase())
                .filter(Boolean)}
              multiple={b.maxFiles > 1}
              onSelectFiles={(picked) => void b.addFiles(picked)}
              onBrowseLocal={() => fileInput.current?.click()}
            />
          )}

          {b.notice && (
            <AppAlert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" />
              <AppAlertTitle>{b.notice}</AppAlertTitle>
            </AppAlert>
          )}

          {b.queue.length > 0 && (
            <ul className="space-y-2" aria-label={t("pdfMeta.selectedList")} data-testid="batch-file-list">
              {b.queue.map((item, idx) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-start gap-3 rounded-xl border border-border/60 bg-background/60 p-2.5"
                  data-testid={`queue-item-${idx}`}
                >
                  <FileTypeTile filename={item.file.name} status={item.status} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-medium" title={item.file.name}>
                      {item.file.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                      <span>{formatBytes(item.file.size)}</span>
                      {item.pageCount !== undefined && <span>· {t("pdfws.pagesCount", { count: item.pageCount })}</span>}
                      {item.dimensionsLabel && <span>· {item.dimensionsLabel}</span>}
                      {item.status === "inspecting" && (
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" /> {t("nUp.reading")}
                        </span>
                      )}
                    </div>
                    {item.status === "error" && <p className="text-xs font-medium text-destructive">{item.error}</p>}
                    {item.unlocked && item.status === "ready" && (
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-success">
                        <LockOpen className="h-3.5 w-3.5" aria-hidden="true" /> {t("pdfMeta.unlockedOk")}
                      </p>
                    )}
                    {item.status === "needsPassword" && (
                      <PdfPasswordCard
                        id={item.id}
                        fileName={item.file.name}
                        value={item.passwordInput ?? ""}
                        onChange={(val) => b.patchItem(item.id, { passwordInput: val })}
                        onUnlock={() => void b.unlock(item.id)}
                        wrong={!!item.wrongPassword}
                        unlocking={!!item.unlocking}
                        disabled={b.busy}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-0.5">
                    {isOffice && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={t("pdfws.previewSource", { name: item.file.name })}
                        onClick={() => setViewFile({ file: item.file, filename: item.file.name })}
                        data-testid={`preview-source-${idx}`}
                      >
                        <Eye className="h-4 w-4" />
                      </AppButton>
                    )}
                    {config.reorderable && b.queue.length > 1 && (
                      <>
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={b.busy || idx === 0}
                          aria-label={`Move ${item.file.name} up`}
                          onClick={() => b.move(idx, idx - 1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={b.busy || idx === b.queue.length - 1}
                          aria-label={`Move ${item.file.name} down`}
                          onClick={() => b.move(idx, idx + 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </AppButton>
                      </>
                    )}
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      disabled={b.busy}
                      aria-label={`Delete ${item.file.name}`}
                      onClick={() => b.remove(item.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </AppButton>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {view === "split" && (
            <section className="space-y-2" aria-label={t("pdfws.howToSplit")}>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("pdfws.howToSplit")}</h4>
              <SplitPlanner
                values={v}
                setValues={b.setValue}
                pageCount={b.validItems[0]?.pageCount}
                items={b.validItems.map((q) => ({ id: q.id, name: q.file.name, pageCount: q.pageCount ?? 0 }))}
                fileCount={b.validItems.length}
                disabled={b.busy}
              />
            </section>
          )}

          {config.options.length > 0 && (
            <section className="space-y-2 border-t border-border pt-3" aria-label={t("studio.options")}>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("studio.options")}</h4>
              <PdfOptionsPanel config={config} values={b.values} effective={v} setValue={b.setValue} disabled={b.busy} />
            </section>
          )}

          {b.error && (
            <AppAlert variant="destructive" role="alert" data-testid="run-error">
              <AlertTriangle className="h-4 w-4" />
              <AppAlertTitle>{b.error}</AppAlertTitle>
            </AppAlert>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t border-border/60 bg-toolbar px-3 py-2" data-testid="run-bar">
          {b.running && <ActivityProgress label={t("workspace.processing")} percent={b.progress || 1} />}
          <p id={submitHintId} className="break-words text-xs text-muted-foreground empty:hidden" data-testid="submit-hint">
            {!b.running && hint}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2 max-md:flex-nowrap">
            <AppButton
              type="button"
              size="sm"
              variant="ghost"
              leftIcon={<RotateCcw />}
              onClick={b.reset}
              disabled={b.busy || (b.queue.length === 0 && Object.keys(b.values).length === 0)}
              data-testid="workspace-clear"
            >
              {t("workspace.clear")}
            </AppButton>
            <AppButton
              type="button"
              size="sm"
              variant={b.running ? "outline" : "default"}
              aria-disabled={!b.running && (b.busy || Boolean(b.reason))}
              aria-describedby={!b.running && hint ? submitHintId : undefined}
              className={cn("aria-disabled:cursor-not-allowed aria-disabled:opacity-50", PHONE_PRIMARY_ACTION)}
              leftIcon={b.running ? <X /> : <Sparkles />}
              onClick={() => {
                if (b.running) b.cancel();
                else if (!b.busy && !b.reason) void b.run();
              }}
              data-testid={b.running ? "workspace-cancel" : "batch-pdf-submit-btn"}
            >
              {b.running
                ? t("studio.cancel")
                : b.validItems.length > 1 && config.minFiles !== 2 && !config.reorderable
                  ? `${submitLabel} (${b.validItems.length})`
                  : submitLabel}
            </AppButton>
          </div>
        </div>
      </div>
    </PaneFrame>
  );

  /* ---------------- right: pages / result ---------------- */
  const grid = (mode: "select" | "order" | "view") => (
    <PagesPicker
      files={items}
      fileIndex={safeIndex}
      onFileIndex={(i) => {
        setFileIndex(i);
        setPage(1);
      }}
      activePage={page}
      onActivePage={setPage}
      mode={mode}
      value={config.pagePicker ? String(v[config.pagePicker.key] ?? "") : ""}
      onChange={config.pagePicker ? (val) => b.setValue({ [config.pagePicker!.key]: val }) : undefined}
      verb={config.pagePicker?.verb}
      blankMeansAll={config.pagePicker?.blankMeansAll}
      autoSelectAll={config.pagePicker ? config.pagePicker.verb !== "remove" : false}
      rotation={rotation}
      groups={groups}
      disabled={b.busy}
    />
  );
  const big = (
    <PagesBigPreview
      file={cur?.file ?? null}
      name={cur?.name}
      password={cur?.password}
      pageCount={cur?.pageCount ?? 1}
      page={page}
      onPage={setPage}
      rotation={turns(page) ? rotation : 0}
    />
  );
  const gridAndBig = (mode: "select" | "order" | "view") =>
    !cur ? (
      <EmptyPages text={t("pdfws.addToSeePages")} />
    ) : (
      <div
        className={cn("grid h-full min-h-0", wide ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : "grid-rows-[minmax(0,1fr)_minmax(0,1fr)]")}
      >
        <div className={cn("min-h-0", wide ? "border-r border-border/60" : "border-b border-border/60")}>{big}</div>
        <div className="min-h-0">{grid(mode)}</div>
      </div>
    );

  let pagesBody: React.ReactNode;
  if (b.queue.length === 0 || (view !== "files" && !cur))
    pagesBody = (
      <EmptyPages text={b.lockedCount > 0 ? t("pdfMeta.enterPasswordToContinue", { count: b.lockedCount }) : t("pdfws.addToSeePages")} />
    );
  else if (view === "files") {
    pagesBody = (
      <div className="flex h-full min-h-0 flex-col overflow-y-auto">
        <PagesFilesGrid
          items={b.queue.map((q) => ({
            id: q.id,
            file: q.file,
            pageCount: q.pageCount,
            password: q.password,
            locked: q.status === "needsPassword",
          }))}
          kind={kindOfInput}
          onMove={b.move}
          onRemove={b.remove}
          disabled={b.busy}
          activeId={cur?.id}
          onActive={(id) =>
            setFileIndex(
              Math.max(
                0,
                b.validItems.findIndex((x) => x.id === id),
              ),
            )
          }
        />
        <p className="px-3 pb-3 text-xs text-muted-foreground">{t("pdfws.joinHint")}</p>
      </div>
    );
  } else if (view === "select" || view === "order") pagesBody = gridAndBig(view);
  else if (view === "split") pagesBody = gridAndBig("view");
  else if (view === "watermark")
    pagesBody = (
      <div className="h-full overflow-y-auto p-3">
        <WatermarkLivePreview items={stampFiles} values={v} setValues={b.setValue} disabled={b.busy} />
      </div>
    );
  else if (view === "pagenum")
    pagesBody = (
      <div className="h-full overflow-y-auto p-3">
        <PageNumberLivePreview items={stampFiles} values={v} setValues={b.setValue} disabled={b.busy} />
      </div>
    );
  else if (view === "sign")
    pagesBody = (
      <div className="h-full overflow-y-auto p-3">
        <SignEditor files={stampFiles} stamps={b.signStamps} onChange={b.setSignStamps} disabled={b.busy} />
      </div>
    );
  else if (isOffice) {
    pagesBody = (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="max-w-sm text-sm text-muted-foreground">{t("pdfws.officeHint")}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {b.validItems.map((q) => (
            <AppButton
              key={q.id}
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={() => setViewFile({ file: q.file, filename: q.file.name })}
            >
              {q.file.name}
            </AppButton>
          ))}
        </div>
      </div>
    );
  } else pagesBody = gridAndBig("view");

  const activeTab = b.results.length > 0 ? tab : "pages";
  const output = (
    <div className="h-full min-h-0" ref={rightRef}>
      <PaneZoom
        label={t("pdfws.pagesAndResult")}
        testId="result-pane"
        tabs={
          <AppTabs
            look="tint"
            aria-label={t("pdfws.pagesAndResult")}
            panelIdPrefix={tabsId}
            value={activeTab}
            onValueChange={(value) => setPageView({ results: b.results, tab: value })}
            items={[
              { value: "pages", label: t("pdfws.pages"), "data-testid": "right-tab-pages" },
              {
                value: "result",
                label: b.results.length > 0 ? `${t("studio.output")} (${b.results.length})` : t("studio.output"),
                disabled: b.results.length === 0,
                "data-testid": "right-tab-result",
              },
            ]}
          />
        }
      >
        <AppTabPanels idPrefix={tabsId} values={["pages", "result"]} activeValue={activeTab} className="relative min-h-0 flex-1">
          {activeTab === "result" ? (
            <PdfResultsPanel
              results={b.results}
              sources={sources}
              zipping={b.zipping}
              onDownloadAll={() => void b.downloadAll()}
              onError={b.setError}
            />
          ) : (
            pagesBody
          )}
        </AppTabPanels>
        <FilePreviewModal target={viewFile} onClose={() => setViewFile(null)} />
      </PaneZoom>
    </div>
  );

  const totalIn = b.queue.reduce((n, q) => n + q.file.size, 0);
  const outTotal = b.results.reduce((n, r) => n + (r.kind === "tables" ? 0 : r.sizeBytes), 0);
  const status = (
    <>
      <RunStatusAnnouncement running={b.running} failed={Boolean(b.error)} completed={b.results.length > 0} />
      {b.running ? (
        <span className="inline-flex items-center gap-1.5 text-primary" data-testid="status-running">
          <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t("workspace.processing")} <span className="tabular-nums">{Math.round(b.progress)}%</span>
        </span>
      ) : b.error ? (
        <span className="inline-flex items-center gap-1.5 text-destructive" data-testid="status-error">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          {t("studio.status.error")}
        </span>
      ) : b.results.length > 0 ? (
        <span className="text-success" data-testid="status-done">
          {t("studio.status.done")}
        </span>
      ) : (
        <span>{t("studio.status.ready")}</span>
      )}
      {b.queue.length > 0 && (
        <span className="tabular-nums">
          {b.queue.length} {t("studio.status.files")} · {formatBytes(totalIn)}
        </span>
      )}
      <span className="ml-auto flex items-center gap-3 tabular-nums">
        {b.results.length > 0 && outTotal > 0 && (
          <span data-testid="status-output-size">
            {t("studio.status.output")}: {formatBytes(outTotal)}
          </span>
        )}
        {b.doneSec && b.results.length > 0 && <span data-testid="status-time">{b.doneSec}s</span>}
      </span>
    </>
  );

  return (
    <>
      <WorkspaceShell
        slug={detail.tool.slug}
        title={detail.tool.name}
        toolbar={null}
        input={input}
        output={output}
        inputLabel={t("studio.files")}
        outputLabel={t("pdfws.pagesAndResult")}
        status={status}
        completedResult={!b.busy && b.results.length ? b.results : null}
        mobilePane={mobilePane}
        onMobilePane={setMobilePane}
        previewMode={previewMode}
      />
    </>
  );
}

function EmptyPages({ text }: { text: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
      <FileText className="mx-auto mb-2 size-8 text-muted-foreground" aria-hidden="true" />
      <p className="max-w-xs text-sm text-muted-foreground" data-testid="pages-empty">
        {text}
      </p>
    </div>
  );
}
