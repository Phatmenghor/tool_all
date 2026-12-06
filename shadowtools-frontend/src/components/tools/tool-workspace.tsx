"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { AppAlert, AppAlertTitle, AppButton, AppCard, AppProgress } from "@/components/custom";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import { OptionsForm, OptionValues, defaultsFor, serializeOptions, validateOptions } from "@/components/tools/options-form";
import { ResultPanel } from "@/components/tools/result-panel";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage, NETWORK_MESSAGE } from "@/lib/errors";
import { useAppSelector } from "@/redux/store";
import { selectPlanLimits } from "@/redux/features/account/store/selectors/account-selectors";
import { getToken } from "@/utils/local-storage/token";
import { JobResponse, ToolDetail } from "@/types/catalog";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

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
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => () => xhrRef.current?.abort(), []);

  const busy = phase === "uploading" || phase === "processing";
  const maxFileMb = limits?.maxFileMb ?? 15;
  const isKh = locale === "kh";
  const fileLabel = (isKh && fileRules?.labelKh?.trim() ? fileRules.labelKh : fileRules?.label) ?? "";
  const extraLabel = (isKh && definition.extraFile?.labelKh?.trim() ? definition.extraFile.labelKh : definition.extraFile?.label) ?? "";

  const reason = useMemo(() => {
    if (fileRules) {
      if (files.length < fileRules.min) return fileRules.min === 1 ? t("workspace.addOneFile", { label: fileLabel.toLowerCase() }) : t("workspace.addMinFiles", { min: fileRules.min });
    }
    if (definition.extraFile?.required && !extra) return t("workspace.addExtra", { label: extraLabel });
    if (definition.extraFile && values["mode"] === "image" && !extra) return t("workspace.addExtra", { label: extraLabel });
    return validateOptions(fields, values, locale);
  }, [fileRules, fileLabel, files.length, definition.extraFile, extraLabel, extra, fields, values, locale, t]);

  const reset = () => {
    setPhase("idle");
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const submit = () => {
    reset();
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
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.upload.onload = () => { setProgress(100); setPhase("processing"); };
    xhr.onerror = () => { setPhase("error"); setError({ message: NETWORK_MESSAGE }); };
    xhr.onabort = () => setPhase("idle");
    xhr.onload = () => {
      let body: { success?: boolean; message?: string; data?: JobResponse & { errorCode?: string } } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* non-JSON error page */ }
      if (xhr.status >= 200 && xhr.status < 300 && body.success && body.data) {
        setResult(body.data);
        setPhase("done");
      } else {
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

  if (tool.strategy === "CLIENT_SIDE" || (tool.strategy === "HYBRID" && !fileRules)) {
    return <ClientToolWorkspace detail={detail} />;
  }

  return (
    <AppCard className="space-y-6 rounded-3xl p-5 sm:p-8">
      {limits && fileRules && (
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" aria-live="polite">
          <span>up to {limits.maxFileMb} MB · {limits.maxPages} pages</span>
        </p>
      )}

      {fileRules && (
        <FileDropzone label={fileLabel} accept={fileRules.accept} max={fileRules.max} files={files} onChange={(f) => { setFiles(f); if (phase !== "uploading") reset(); }} disabled={busy} maxFileMb={maxFileMb} />
      )}

      {definition.extraFile && (
        <div className="space-y-2">
          <label htmlFor="extra-file" className="text-sm font-medium">{extraLabel}</label>
          <input id="extra-file" type="file" accept={definition.extraFile.accept.join(",")} disabled={busy}
            onChange={(e) => setExtra(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground" />
        </div>
      )}

      {fields.length > 0 && <OptionsForm fields={fields} values={values} onChange={setValues} disabled={busy} />}

      <div className="space-y-3">
        {previewMode && engineAvailable === false && (
          <AppAlert role="status" data-testid="engine-missing-notice">
            <AlertTriangle className="h-4 w-4" />
            <AppAlertTitle>{t("admin.toolPreview.engineMissingNotice")}</AppAlertTitle>
          </AppAlert>
        )}
        <AppButton size="lg" className="w-full sm:w-auto" loading={busy} disabled={!!reason} onClick={submit}>
          {phase === "uploading" ? t("workspace.uploading") : phase === "processing" ? t("workspace.processing") : isText ? t("workspace.run") : isJson ? t("workspace.analyse") : t("workspace.processFile")}
        </AppButton>
        {!busy && reason && <p className="text-sm text-muted-foreground">{reason}</p>}
      </div>

      {phase === "uploading" && (
        <div className="space-y-1" role="status" aria-live="polite">
          <AppProgress value={progress} aria-label="Upload progress" />
          <p className="text-xs text-muted-foreground">{t("workspace.uploadingProgress", { size: formatBytes(files.reduce((s, f) => s + f.size, 0)), progress })}</p>
        </div>
      )}
      {phase === "processing" && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin" /> {t(isText ? "workspace.processingText" : "workspace.processingLong")}
        </p>
      )}

      {phase === "error" && error && (
        <AppAlert variant="destructive" role="alert">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle>{error.message}</AppAlertTitle>
        </AppAlert>
      )}

      {phase === "done" && result && (
        <>
          <ResultPanel result={result} isJson={jsonCapable && /\.json$/i.test(result.filename ?? "")} isText={isText} />
          <AppButton variant="outline" onClick={() => { setFiles([]); setExtra(null); reset(); }}>{isText ? t("workspace.editInput") : "Start over"}</AppButton>
        </>
      )}
    </AppCard>
  );
}
