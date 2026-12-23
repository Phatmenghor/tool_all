"use client";

/* State of a PDF / office-to-PDF tool in the workspace: the queue of files (read on arrival, passwords, order), the settings, the run, and the results.
 * It runs the same engines as before (MIGRATED_PDF_TOOLS[slug].runBatch), so output is identical. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { fillDefaults } from "@/lib/option-defaults";
import { saveBlobAs } from "@/lib/download";
import type { SignStamp } from "@/components/tools/pdf/signature-utils";
import {
  MIGRATED_PDF_TOOLS,
  PdfPasswordRequiredError,
  buildZipArchive,
  inspectPdfSummary,
  type BatchResultItem,
  type MigratedPdfToolConfig,
  type PdfToolOptionField,
} from "@/tools/pdf";
import { closePdf } from "../lib/pages-render";

export interface QueuedFile {
  id: string;
  file: File;
  status: "inspecting" | "ready" | "needsPassword" | "error";
  pageCount?: number;
  dimensionsLabel?: string;
  error?: string;
  password?: string;
  passwordInput?: string;
  wrongPassword?: boolean;
  unlocked?: boolean;
  unlocking?: boolean;
}

/** Local files are read in the tab; this cap keeps very large files from freezing it. */
export const MAX_PDF_FILE_MB = 200;

const uid = () => Math.random().toString(36).slice(2, 10);

/** Starting values: number fields start empty (the placeholder shows the default), the rest get their default. */
function startValues(fields: PdfToolOptionField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (f.default !== undefined && f.type !== "number") out[f.key] = f.default;
  return out;
}

function allDefaults(fields: PdfToolOptionField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (f.default !== undefined) out[f.key] = f.default;
  return out;
}

/** Extensions a tool accepts, from its accept string (".pdf,application/pdf" -> [".pdf"]). */
export const acceptedExtensions = (accept: string) =>
  accept
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter((a) => a.startsWith("."));

/** Runs a PDF tool over many files and collects the results. */
export function usePdfBatch(slug: string) {
  const config: MigratedPdfToolConfig | undefined = MIGRATED_PDF_TOOLS[slug];
  const isPdfInput = config?.inputKind === "pdf" || config?.inputKind === "compare";
  const maxFiles = config?.maxFiles ?? 100;
  const minFiles = config?.minFiles ?? 1;
  const { t } = useOptionalI18n();
  const tRef = useRef(t);
  tRef.current = t;

  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>(() => startValues(config?.options ?? []));
  const [signStamps, setSignStamps] = useState<Record<string, SignStamp[]>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<BatchResultItem[]>([]);
  const [doneSec, setDoneSec] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);
  const token = useRef(0);
  const queueRef = useRef<QueuedFile[]>([]);
  queueRef.current = queue;

  const reset = useCallback(() => {
    token.current++;
    for (const q of queueRef.current) closePdf(q.file);
    setQueue([]);
    setValues(startValues(config?.options ?? []));
    setSignStamps({});
    setResults([]);
    setError(null);
    setNotice(null);
    setRunning(false);
    setProgress(0);
    setDoneSec(null);
  }, [config]);

  // A different tool starts clean; leaving the page frees the open documents.
  useEffect(() => {
    reset();
  }, [slug, reset]);
  useEffect(
    () => () => {
      token.current++;
      for (const q of queueRef.current) closePdf(q.file);
    },
    [],
  );

  const inspecting = queue.some((q) => q.status === "inspecting");
  const validItems = useMemo(() => queue.filter((q) => q.status === "ready"), [queue]);
  const lockedCount = queue.filter((q) => q.status === "needsPassword").length;
  const busy = inspecting || running || zipping;
  const effectiveValues = useMemo(() => fillDefaults(values, allDefaults(config?.options ?? [])), [values, config]);

  const patchItem = (id: string, patch: Partial<QueuedFile>) => setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));

  const inspectOne = useCallback(
    async (id: string, file: File, password?: string) => {
      if (!isPdfInput) {
        setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, status: "ready", password } : q)));
        return;
      }
      try {
        const info = await inspectPdfSummary(file, password);
        setQueue((prev) =>
          prev.map((q) =>
            q.id === id
              ? {
                  ...q,
                  status: "ready",
                  pageCount: info.pageCount,
                  dimensionsLabel: info.dimensionsLabel,
                  password,
                  error: undefined,
                  unlocking: false,
                  wrongPassword: false,
                  unlocked: !!password,
                }
              : q,
          ),
        );
      } catch (err) {
        if (err instanceof PdfPasswordRequiredError) {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === id ? { ...q, status: "needsPassword", error: err.message, unlocking: false, wrongPassword: !!password } : q,
            ),
          );
        } else {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === id
                ? {
                    ...q,
                    status: "error",
                    error: err instanceof Error ? err.message : tRef.current("workspace.couldNotRead"),
                    unlocking: false,
                  }
                : q,
            ),
          );
        }
      }
    },
    [isPdfInput],
  );

  /** Adds files (checks the type, the size and the limit, then reads each PDF for its page count). Returns once they are all read. */
  const addFiles = useCallback(
    async (incoming: File[]) => {
      if (!config || busy) return;
      setNotice(null);
      setError(null);
      const exts = acceptedExtensions(config.accept);
      const good: File[] = [];
      const skipped: string[] = [];
      for (const f of incoming) {
        const okType = exts.length === 0 || exts.some((e) => f.name.toLowerCase().endsWith(e));
        if (!okType) skipped.push(tRef.current("workspace.notType", { name: f.name, types: exts.join(" / ") }));
        else if (f.size > MAX_PDF_FILE_MB * 1024 * 1024)
          skipped.push(tRef.current("workspace.tooLarge", { name: f.name, mb: MAX_PDF_FILE_MB }));
        else good.push(f);
      }
      // A one-file tool replaces its file; a multi-file tool appends until the limit.
      const base = maxFiles === 1 ? [] : queueRef.current;
      if (maxFiles === 1) for (const q of queueRef.current) closePdf(q.file);
      const room = Math.max(0, maxFiles - base.length);
      const slice = good.slice(0, room);
      if (good.length > room) skipped.push(tRef.current("workspace.maxFilesAllowed", { max: maxFiles }));
      if (skipped.length) setNotice(skipped.join(" · "));
      if (slice.length === 0) return;
      const entries: QueuedFile[] = slice.map((file) => ({ id: uid(), file, status: isPdfInput ? "inspecting" : "ready" }));
      setQueue([...base, ...entries]);
      setResults([]);
      setDoneSec(null);
      if (isPdfInput) await Promise.all(entries.map((e) => inspectOne(e.id, e.file)));
    },
    [config, busy, maxFiles, isPdfInput, inspectOne],
  );

  const unlock = useCallback(
    async (id: string) => {
      const target = queueRef.current.find((q) => q.id === id);
      if (!target) return;
      patchItem(id, { unlocking: true });
      await inspectOne(id, target.file, target.passwordInput ?? "");
    },
    [inspectOne],
  );

  const move = useCallback((from: number, to: number) => {
    setQueue((prev) => {
      if (from === to || from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev;
      const next = [...prev];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return next;
    });
    setResults([]);
  }, []);

  const remove = useCallback((id: string) => {
    const gone = queueRef.current.find((q) => q.id === id);
    if (gone) closePdf(gone.file);
    setQueue((prev) => prev.filter((q) => q.id !== id));
    setResults([]);
  }, []);

  const setValue = useCallback((patch: Record<string, unknown>) => setValues((prev) => ({ ...prev, ...patch })), []);

  const reason = useMemo(() => {
    if (!config) return null;
    if (lockedCount > 0) return null;
    if (validItems.length < minFiles) return minFiles > 1 ? t("workspace.addMinFiles", { min: minFiles }) : t("workspace.addAFile");
    for (const f of config.options) {
      if (!f.required) continue;
      const v = values[f.key];
      const empty = f.type === "checkbox" ? v !== true : v === undefined || v === null || String(v).trim() === "";
      if (empty) return t("tool.requiredField", { label: f.label });
    }
    return null;
  }, [config, lockedCount, validItems.length, minFiles, values, t]);

  const run = useCallback(async () => {
    if (!config || busy || reason) return;
    const my = ++token.current;
    setRunning(true);
    setError(null);
    setResults([]);
    setDoneSec(null);
    setProgress(1);
    const startedAt = performance.now();
    const smooth = createSmoothProgress((p) => setProgress((prev) => Math.max(prev, p)));
    try {
      const produced = await config.runBatch({
        items: validItems.map((q) => ({ file: q.file, password: q.password })),
        values: config.needsSignature ? { ...effectiveValues, signStamps: validItems.map((q) => signStamps[q.id] ?? []) } : effectiveValues,
        overlayFile: null,
        signatureBlob: null,
        pastedText: "",
        formValues: {},
        onProgress: (pct) => {
          if (my === token.current) setProgress((prev) => Math.max(prev, pct));
        },
      });
      smooth.finish();
      if (my !== token.current) return;
      const ms = Math.max(10, performance.now() - startedAt);
      setDoneSec((ms / 1000).toFixed(ms < 1000 ? 2 : 1));
      setProgress(100);
      setResults(produced);
    } catch (err) {
      smooth.stop();
      if (my === token.current) setError(err instanceof Error ? err.message : "Processing failed. Please check the inputs.");
    } finally {
      if (my === token.current) {
        setRunning(false);
        window.setTimeout(() => setProgress(0), 300);
      }
    }
  }, [config, busy, reason, validItems, effectiveValues, signStamps]);

  /** Stops waiting for the run: the result is dropped when the engine finishes. */
  const cancel = useCallback(() => {
    token.current++;
    setRunning(false);
    setProgress(0);
  }, []);

  /** Every result in one ZIP (single results are downloaded as they are). */
  const downloadAll = useCallback(async () => {
    if (results.length === 0 || zipping) return;
    setZipping(true);
    try {
      const entries = results.flatMap((res): { name: string; data: Blob }[] => {
        if (res.kind === "images")
          return res.images.map((im) => ({ name: `${res.sourceName.replace(/\.[^.]+$/, "")}/${im.filename}`, data: im.blob }));
        if (res.kind === "tables") return [];
        return [{ name: res.outputName, data: res.blob }];
      });
      const blob = await buildZipArchive(entries);
      saveBlobAs(blob, `${slug}-results.zip`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not package the ZIP.");
    } finally {
      setZipping(false);
    }
  }, [results, zipping, slug]);

  return {
    config,
    isPdfInput,
    maxFiles,
    minFiles,
    queue,
    setQueue,
    validItems,
    lockedCount,
    inspecting,
    busy,
    values,
    effectiveValues,
    setValue,
    signStamps,
    setSignStamps,
    notice,
    setNotice,
    running,
    progress,
    error,
    setError,
    results,
    setResults,
    doneSec,
    zipping,
    reason,
    addFiles,
    unlock,
    move,
    remove,
    patchItem,
    reset,
    run,
    cancel,
    downloadAll,
  };
}

export type PdfBatch = ReturnType<typeof usePdfBatch>;
