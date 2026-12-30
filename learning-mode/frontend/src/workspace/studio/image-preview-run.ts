"use client";

/* Runs the tool's own engine on one image (or the whole set for a collage) a moment after every change, so the stage always shows the real result and its real size. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { validateOptions, withDefaults, type OptionValues } from "@/components/tools/options-form";
import type { OptionField } from "@/features/categories";
import type { ClientTool } from "@/tools/types";
import { batchItemsOf } from "../panels/batch-results";

interface PreviewResult {
  blob: Blob;
  name: string;
  mime: string;
  size: number;
  summary?: string;
}

export interface PreviewRun {
  /** The result for the files being shown now (never the previous file's). */
  result: PreviewResult | null;
  running: boolean;
  error: string | null;
  /** Milliseconds the last run took. */
  ms: number | null;
}

interface Args {
  engine: ClientTool;
  slug: string;
  fields: OptionField[];
  values: OptionValues;
  files: File[];
  enabled: boolean;
  delay?: number;
}

const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

/** Runs the engine on a downscaled image for the live preview. */
export function usePreviewRun({ engine, slug, fields, values, files, enabled, delay = 260 }: Args): PreviewRun {
  const [state, setState] = useState<PreviewRun & { forFiles: string }>({
    result: null,
    running: false,
    error: null,
    ms: null,
    forFiles: "",
  });
  const filesKey = useMemo(() => files.map(fileKey).join("|"), [files]);
  const seq = useRef(0);
  const { t, locale } = useOptionalI18n();
  const invalid = useMemo(() => validateOptions(fields, values, { t, kh: locale === "kh" }), [fields, values, t, locale]);
  const key = useMemo(() => JSON.stringify([withDefaults(fields, values), files.map(fileKey)]), [fields, values, files]);
  const filesRef = useRef(files);
  filesRef.current = files;
  const valuesRef = useRef(values);
  valuesRef.current = values;

  useEffect(() => {
    if (!enabled || files.length === 0 || invalid) {
      seq.current++;
      setState((s) =>
        s.result === null && !s.running && s.error === null
          ? s
          : { result: null, running: false, error: invalid && files.length > 0 ? invalid : null, ms: null, forFiles: "" },
      );
      return;
    }
    const my = ++seq.current;
    setState((s) => ({ ...s, running: true, error: null }));
    const timer = window.setTimeout(async () => {
      const t0 = performance.now();
      try {
        const out = await engine.run({ text: "", options: withDefaults(fields, valuesRef.current), files: filesRef.current });
        if (my !== seq.current) return;
        const item = batchItemsOf(out, slug).find((i) => i.status === "ok" && i.blob);
        if (!item?.blob) {
          const failed = batchItemsOf(out, slug).find((i) => i.status === "error");
          throw new Error(failed?.error ?? "No result.");
        }
        setState({
          result: {
            blob: item.blob,
            name: item.outputName ?? item.input,
            mime: item.mime ?? item.blob.type,
            size: item.blob.size,
            summary: item.summary,
          },
          running: false,
          error: null,
          ms: performance.now() - t0,
          forFiles: filesRef.current.map(fileKey).join("|"),
        });
      } catch (err) {
        if (my !== seq.current) return;
        setState((s) => ({
          result: s.result,
          running: false,
          error: err instanceof Error ? err.message : "Processing failed.",
          ms: null,
          forFiles: s.forFiles,
        }));
      }
    }, delay);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` encodes every input that changes the request; files and fields are read through refs
  }, [key, enabled, invalid, engine, slug, delay]);

  return { result: state.forFiles === filesKey ? state.result : null, running: state.running, error: state.error, ms: state.ms };
}
