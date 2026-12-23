"use client";

/** Tool workspace component (tools area). */
import { getApiBaseUrl } from "@/config/env";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, RotateCcw, Sparkles } from "lucide-react";
import { AppAlert, AppAlertTitle, AppButton, AppCard, ToolResultSkeleton } from "@/components/custom";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { ToolWorkspaceHost, usesWorkspace } from "@/workspace";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { FilePreviewModal, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { ToolAssist } from "@/components/tools/tool-assist";
import { OptionsForm, OptionValues, defaultsFor, serializeOptions, validateOptions } from "@/components/tools/options-form";
import { useScrollToResult } from "@/hooks/use-scroll-to-result";
import { ResultPanel } from "@/components/tools/result-panel";
import { clampPercent, createSmoothProgress, type SmoothProgressController } from "@/lib/progress";
import { getCustomToolUi } from "@/tools/ui-registry";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage, NETWORK_MESSAGE } from "@/lib/errors";
import { useAppSelector } from "@/redux/store";
import { selectPlanLimits } from "@/features/auth/account/store/selectors/account-selectors";
import { getToken } from "@/utils/local-storage/token";
import { JobResponse, ToolDetail } from "@/features/catalogs";

const API = getApiBaseUrl();

type Phase = "idle" | "uploading" | "processing" | "done" | "error";

/**
 * Generic tool UI driven entirely by the tool's catalog definition (file rules + option schema). Every real step is
 * shown honestly: the progress bar is the browser's actual upload progress; afterwards "Processing" is a busy state, not a percentage.
 */
export interface ToolWorkspaceProps {
  detail: ToolDetail;
  /** Admin preview: always render the real workspace, even when the tool is not public / not usable. */
  previewMode?: boolean;
  /** Where the job is posted (default: the public endpoint). */
  submitEndpoint?: string;
  /** Preview only: false = the processing engine is not registered on the worker yet. */
  engineAvailable?: boolean;
}

export function ToolWorkspace({ detail, previewMode = false, submitEndpoint = "/api/v1/public/jobs", engineAvailable }: ToolWorkspaceProps) {
  const { t, locale } = useOptionalI18n();
  const { tool, definition } = detail;
  const limits = useAppSelector(selectPlanLimits);
  const fileRules = definition.files;
  const fields = useMemo(() => definition.options ?? [], [definition.options]);
  // Color tools that can draw a picture declare "json|png": the report shows for CSS / table results and the picture for PNG results
  const jsonCapable = (definition.output ?? "").split("|").includes("json");
  const isJson = jsonCapable;
  const isText = definition.output === "text";

  const [files, setFiles] = useState<File[]>([]);
  const [extra, setExtra] = useState<File | null>(null);
  const [values, setValues] = useState<OptionValues>(() => defaultsFor(fields));
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<JobResponse | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [previewTarget, setPreviewTarget] = useState<FilePreviewTarget | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const smoothRef = useRef<SmoothProgressController | null>(null);

  useEffect(() => () => {
    xhrRef.current?.abort();
    smoothRef.current?.stop();
  }, []);

  const resultRef = useScrollToResult<HTMLDivElement>((phase === "done" && !!result) || (phase === "error" && !!error));
  const busy = phase === "uploading" || phase === "processing";
  const maxFileMb = limits?.maxFileMb ?? 15;

  const reason = useMemo(() => {
    if (fileRules) {
      if (files.length < fileRules.min) return fileRules.min === 1 ? t("workspace.addOneFile", { label: fileRules.label.toLowerCase() }) : t("workspace.addMinFiles", { min: fileRules.min });
    }
    if (definition.extraFile?.required && !extra) return t("workspace.addExtra", { label: definition.extraFile.label });
    if (definition.extraFile && values["mode"] === "image" && !extra) return t("workspace.addExtra", { label: definition.extraFile.label });
    return validateOptions(fields, values);
  }, [fileRules, files.length, definition.extraFile, extra, fields, values, t]);

  const reset = () => {
    smoothRef.current?.stop();
    smoothRef.current = null;
    setPhase("idle");
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const submit = () => {
    reset();
    setProgress(1);
    const form = new FormData();
    form.append("tool", tool.slug);
    form.append("options", JSON.stringify(serializeOptions(fields, values)));
    files.forEach((f) => form.append("files", f, f.name));
    if (extra && definition.extraFile) {
      form.append("extraName", definition.extraFile.name);
      form.append("extra", extra, extra.name);
    }
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", `${API}${submitEndpoint}`);
    xhr.setRequestHeader("Accept-Language", locale);
    const token = getToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        setProgress(clampPercent(Math.round((e.loaded / e.total) * 45), 1, 45));
      }
    };
    xhr.upload.onload = () => {
      setPhase("processing");
      smoothRef.current?.stop();
      smoothRef.current = createSmoothProgress((pct) => setProgress(pct), { start: 46, ceiling: 94, intervalMs: 180 });
    };
    xhr.onerror = () => {
      smoothRef.current?.stop();
      setPhase("error");
      setError({ message: NETWORK_MESSAGE });
    };
    xhr.onabort = () => {
      smoothRef.current?.stop();
      setPhase("idle");
    };
    xhr.onload = () => {
      let body: { success?: boolean; message?: string; data?: JobResponse & { errorCode?: string } } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* non-JSON error page */ }
      if (xhr.status >= 200 && xhr.status < 300 && body.success && body.data) {
        smoothRef.current?.finish();
        setProgress(100);
        setResult(body.data);
        setPhase("done");
      } else {
        smoothRef.current?.stop();
        setPhase("error");
        setError({ message: getErrorMessage({ response: { status: xhr.status, data: body } }), code: (body.data as { errorCode?: string } | undefined)?.errorCode });
      }
    };
    setPhase("uploading");
    xhr.send(form);
  };

  if (!tool.usable && !previewMode) {
    const planned = tool.status === "PLANNED" || tool.status === "DESIGNED" || tool.status === "IN_PROGRESS";
    return (
      <AppCard className="border-dashed p-8 text-center" role="status">
        <Sparkles className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{planned ? "This tool is coming soon" : "This tool is temporarily unavailable"}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {planned
            ? "We are building it. Nothing here processes files yet, so we do not show a fake upload box."
            : tool.status === "BLOCKED"
            ? "It needs a conversion component that is not enabled on this server yet. Please try another tool in the meantime."
            : "Our processing service is not reachable right now. Please try again in a few minutes."}
        </p>
      </AppCard>
    );
  }

  const isExplicitServer = tool.strategy === "SERVER_WORKER";
  const CustomUi = !isExplicitServer ? (getCustomToolUi(tool.engineCode || tool.slug) ?? getCustomToolUi(tool.slug)) : null;
  if (CustomUi) {
    return <CustomUi detail={detail} previewMode={previewMode} />;
  }

  if (tool.strategy === "CLIENT_SIDE" || (tool.strategy === "HYBRID" && !fileRules)) {
    // The shared full-screen workspace is the default; a tool opts back to the previous page only with `legacy: true` in its screen.
    return usesWorkspace(tool.slug, tool.catalogSlug) ? (
      <ToolWorkspaceHost detail={detail} previewMode={previewMode} />
    ) : (
      <ClientToolWorkspace detail={detail} previewMode={previewMode} />
    );
  }

  return (
    <AppCard className="space-y-5 rounded-3xl border-border/80 p-4 shadow-2xs sm:space-y-7 sm:p-6 md:p-8">
      {limits && fileRules && (
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" aria-live="polite">
          <span>{t("workspace.limits", { mb: limits.maxFileMb, pages: limits.maxPages })}</span>
        </p>
      )}

      {fileRules && (
        <FileDropzone
          label={fileRules.label}
          accept={fileRules.accept}
          max={fileRules.max}
          files={files}
          onChange={(f) => { setFiles(f); if (phase !== "uploading") reset(); }}
          disabled={busy}
          maxFileMb={maxFileMb}
          testPicker={previewMode ? { catalogSlug: tool.catalogSlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
        />
      )}

      {definition.extraFile && (
        <div className="space-y-2">
          <label htmlFor="extra-file" className="text-sm font-medium">{definition.extraFile.label}</label>
          <input id="extra-file" type="file" accept={definition.extraFile.accept.join(",")} disabled={busy}
            onChange={(e) => setExtra(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground" />
        </div>
      )}

      <ToolAssist slug={tool.slug} fieldNames={fields.map((f) => f.name)} files={files} values={values} onChange={setValues} disabled={busy} />
      {fields.length > 0 && <OptionsForm fields={fields} values={values} onChange={setValues} disabled={busy} />}

      <div className="space-y-3 border-t border-border/50 pt-4 sm:pt-5">
        {previewMode && engineAvailable === false && (
          <AppAlert role="status" data-testid="engine-missing-notice">
            <AlertTriangle className="h-4 w-4" />
            <AppAlertTitle>{t("admin.toolPreview.engineMissingNotice")}</AppAlertTitle>
          </AppAlert>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="submit-hint">
            {!busy && reason ? reason : !busy && files.length > 1 ? t("workspace.batchHint", { count: files.length }) : ""}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {!fileRules && (
              <AppButton
                type="button"
                variant="secondary"
                size="default"
                disabled={busy}
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={() => { setFiles([]); setExtra(null); reset(); }}
              >
                {t("workspace.clear")}
              </AppButton>
            )}
            <AppButton
              size="default"
              className="w-full sm:w-auto"
              loading={busy}
              disabled={!!reason}
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={submit}
            >
              {phase === "uploading" ? t("workspace.uploading") : phase === "processing" ? t("workspace.processing") : isText ? t("workspace.run") : isJson ? t("workspace.analyse") : files.length > 1 ? t("workspace.processFiles", { count: files.length }) : t("workspace.processFile")}
            </AppButton>
          </div>
        </div>
      </div>

      <FilePreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />

      {(phase === "uploading" || phase === "processing") && (
        <>
          <ActivityProgress
            label={phase === "uploading" ? t("workspace.uploading") : t("workspace.processing")}
            detail={phase === "processing" ? t(isText ? "workspace.processingText" : "workspace.processingLong") : undefined}
            percent={progress}
            totalBytes={phase === "uploading" ? files.reduce((s, f) => s + f.size, 0) : undefined}
          />
          <ToolResultSkeleton
            variant={isText ? "editor" : isJson ? "summary" : "files"}
            rows={Math.max(1, files.length)}
          />
        </>
      )}

      {phase === "error" && error && (
        <AppAlert ref={resultRef} className="scroll-mt-20" variant="destructive" role="alert">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle>{error.message}</AppAlertTitle>
        </AppAlert>
      )}

      {phase === "done" && result && (
        <div ref={resultRef} className="scroll-mt-20 space-y-4" data-testid="result-anchor">
          <ResultPanel result={result} isJson={jsonCapable && /\.json$/i.test(result.filename ?? "")} isText={isText} />
          <div className="flex justify-center sm:justify-end">
            <AppButton variant="ghost" size="default" className="rounded-xl text-muted-foreground hover:text-foreground" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => { setFiles([]); setExtra(null); reset(); }}>
              {isText ? t("workspace.editInput") : "Start over"}
            </AppButton>
          </div>
        </div>
      )}
    </AppCard>
  );
}
