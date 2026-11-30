"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import { OptionsForm, OptionValues, defaultsFor, serializeOptions, validateOptions } from "@/components/tools/options-form";
import { ResultPanel } from "@/components/tools/result-panel";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectUsage } from "@/redux/features/account/store/selectors/account-selectors";
import { fetchUsageService } from "@/redux/features/account/store/thunks/account-thunks";
import { usageConsumed } from "@/redux/features/account/store/slice/account-slice";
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
  const usage = useAppSelector(selectUsage);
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
  const maxFileMb = usage?.maxFileMb ?? 15;
  const needsPro = tool.premium && usage && !usage.premiumTools;
  const quotaLeft = usage ? usage.remaining : null;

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
    xhr.onerror = () => { setPhase("error"); setError({ message: "Could not reach the server. Check your connection and try again." }); };
    xhr.onabort = () => setPhase("idle");
    xhr.onload = () => {
      let body: { success?: boolean; message?: string; data?: JobResponse & { errorCode?: string } } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* non-JSON error page */ }
      if (xhr.status >= 200 && xhr.status < 300 && body.success && body.data) {
        setResult(body.data);
        setPhase("done");
        dispatch(usageConsumed());
      } else {
        setPhase("error");
        setError({ message: body.message || "Something went wrong. Please try again.", code: (body.data as { errorCode?: string } | undefined)?.errorCode });
        if (xhr.status === 429) dispatch(fetchUsageService());
      }
    };
    setPhase("uploading");
    xhr.send(form);
  };

  if (!tool.usable) {
    const planned = tool.status === "PLANNED" || tool.status === "DESIGNED" || tool.status === "IN_PROGRESS";
    return (
      <div className="rounded-xl border border-dashed p-8 text-center" role="status">
        <Sparkles className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{planned ? "This tool is coming soon" : "This tool is temporarily unavailable"}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {planned
            ? "We are building it. Nothing here processes files yet, so we do not show a fake upload box."
            : tool.status === "BLOCKED"
            ? "It needs a conversion component that is not enabled on this server yet. Please try another tool in the meantime."
            : "Our processing service is not reachable right now. Please try again in a few minutes."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
      {usage && (
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" aria-live="polite">
          <span className="font-medium text-foreground">{usage.plan} plan</span>
          <span>{quotaLeft} of {usage.jobsPerDay} files left today</span>
          <span>up to {usage.maxFileMb} MB · {usage.maxPages} pages</span>
        </p>
      )}

      {needsPro ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200" role="alert">
          <p className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4" /> This is a Pro tool</p>
          <p className="mt-1">Upgrade to use it. <Link href={ROUTES.PUBLIC.PRICING} className="font-medium underline">See plans</Link></p>
        </div>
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
            <Button size="lg" className="w-full sm:w-auto" disabled={busy || !!reason || quotaLeft === 0} onClick={submit}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {phase === "uploading" ? "Uploading…" : phase === "processing" ? "Processing…" : isJson ? "Analyse" : "Process file"}
            </Button>
            {!busy && reason && <p className="text-sm text-muted-foreground">{reason}</p>}
            {quotaLeft === 0 && <p className="text-sm text-destructive">You have used today&apos;s allowance. {usage?.authenticated ? "Upgrade your plan for more." : "Sign in or upgrade for more."}</p>}
          </div>

          {phase === "uploading" && (
            <div className="space-y-1" role="status" aria-live="polite">
              <Progress value={progress} aria-label="Upload progress" />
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
        <div role="alert" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          <div>
            <p className="font-medium text-destructive">{error.message}</p>
            {error.code === "PLAN_REQUIRED" || error.code === "QUOTA_EXCEEDED" ? <p className="mt-1"><Link href={ROUTES.PUBLIC.PRICING} className="underline">See plans</Link></p> : null}
          </div>
        </div>
      )}

      {phase === "done" && result && (
        <>
          <ResultPanel result={result} isJson={isJson} />
          <Button variant="outline" onClick={() => { setFiles([]); setExtra(null); reset(); }}>Start over</Button>
        </>
      )}
    </div>
  );
}
