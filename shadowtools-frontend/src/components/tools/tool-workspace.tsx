"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, Lock, Sparkles } from "lucide-react";
import { AppAlert, AppAlertDescription, AppAlertTitle, AppButton, AppCard, AppProgress } from "@/components/custom";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import { OptionsForm, OptionValues, defaultsFor, serializeOptions, validateOptions } from "@/components/tools/options-form";
import { ResultPanel } from "@/components/tools/result-panel";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { getErrorMessage, NETWORK_MESSAGE } from "@/lib/errors";
import { selectPlanLimits } from "@/redux/features/account/store/selectors/account-selectors";
import { fetchPlanLimitsService } from "@/redux/features/account/store/thunks/account-thunks";
import { getToken } from "@/utils/local-storage/token";
import { JobResponse, ToolDetail } from "@/types/catalog";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

type Phase = "idle" | "uploading" | "processing" | "done" | "error";

/**
 * Generic tool UI driven entirely by the tool's catalog definition (file rules + option schema). Every real step is
 * shown honestly: the progress bar is the browser's actual upload progress; afterwards "Processing" is a busy state, not a percentage.
 */
export function ToolWorkspace({ detail }: { detail: ToolDetail }) {
  const { tool, definition } = detail;
  const dispatch = useAppDispatch();
  const limits = useAppSelector(selectPlanLimits);
  const fileRules = definition.files;
  const fields = useMemo(() => definition.options ?? [], [definition.options]);
  const isJson = definition.output === "json";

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
  const needsPro = tool.premium && limits && !limits.premiumTools;

  const reason = useMemo(() => {
    if (fileRules) {
      if (files.length < fileRules.min) return fileRules.min === 1 ? `Add a ${fileRules.label.toLowerCase()} to continue` : `Add at least ${fileRules.min} files to continue`;
    }
    if (definition.extraFile?.required && !extra) return `Add: ${definition.extraFile.label}`;
    if (definition.extraFile && values["mode"] === "image" && !extra) return `Add: ${definition.extraFile.label}`;
    return validateOptions(fields, values);
  }, [fileRules, files.length, definition.extraFile, extra, fields, values]);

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
    xhr.open("POST", `${API}/api/v1/public/jobs`);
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
        if (xhr.status === 402) dispatch(fetchPlanLimitsService());
      }
    };
    setPhase("uploading");
    xhr.send(form);
  };

  if (!tool.usable) {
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

  return (
    <AppCard className="space-y-6 rounded-3xl p-5 sm:p-8">
      {limits && (
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" aria-live="polite">
          <span>up to {limits.maxFileMb} MB · {limits.maxPages} pages</span>
        </p>
      )}

      {needsPro ? (
        <AppAlert className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200" role="alert">
          <Lock className="h-4 w-4" />
          <AppAlertTitle>This tool is currently restricted</AppAlertTitle>
          <AppAlertDescription>Sign in, or ask an administrator for access.</AppAlertDescription>
        </AppAlert>
      ) : (
        <>
          {fileRules && (
            <FileDropzone label={fileRules.label} accept={fileRules.accept} max={fileRules.max} files={files} onChange={(f) => { setFiles(f); if (phase !== "uploading") reset(); }} disabled={busy} maxFileMb={maxFileMb} />
          )}

          {definition.extraFile && (
            <div className="space-y-2">
              <label htmlFor="extra-file" className="text-sm font-medium">{definition.extraFile.label}</label>
              <input id="extra-file" type="file" accept={definition.extraFile.accept.join(",")} disabled={busy}
                onChange={(e) => setExtra(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground" />
            </div>
          )}

          {fields.length > 0 && <OptionsForm fields={fields} values={values} onChange={setValues} disabled={busy} />}

          <div className="space-y-3">
            <AppButton size="lg" className="w-full sm:w-auto" loading={busy} disabled={!!reason} onClick={submit}>
              {phase === "uploading" ? "Uploading…" : phase === "processing" ? "Processing…" : isJson ? "Analyse" : "Process file"}
            </AppButton>
            {!busy && reason && <p className="text-sm text-muted-foreground">{reason}</p>}
          </div>

          {phase === "uploading" && (
            <div className="space-y-1" role="status" aria-live="polite">
              <AppProgress value={progress} aria-label="Upload progress" />
              <p className="text-xs text-muted-foreground">Uploading {formatBytes(files.reduce((s, f) => s + f.size, 0))}… {progress}%</p>
            </div>
          )}
          {phase === "processing" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status" aria-live="polite">
              <Loader2 className="h-4 w-4 animate-spin" /> Upload complete. Processing your file, this can take a little while for large documents…
            </p>
          )}
        </>
      )}

      {phase === "error" && error && (
        <AppAlert variant="destructive" role="alert">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle>{error.message}</AppAlertTitle>
        </AppAlert>
      )}

      {phase === "done" && result && (
        <>
          <ResultPanel result={result} isJson={isJson} />
          <AppButton variant="outline" onClick={() => { setFiles([]); setExtra(null); reset(); }}>Start over</AppButton>
        </>
      )}
    </AppCard>
  );
}
