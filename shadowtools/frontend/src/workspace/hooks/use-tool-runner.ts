"use client";

/* Loads the tool's engine and runs it: live as you type for cheap tools, on Run for the rest. Same rules as the previous page, so results are identical. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { validateOptions, withDefaults } from "@/components/tools/options-form";
import type { ToolDetail } from "@/features/categories";
import { runtimeT } from "@/i18n/runtime";
import { createSmoothProgress } from "@/lib/progress";
import type { ClientTool, ClientToolOutput } from "@/tools/types";
import { changedFields } from "../lib/options";
import type { RunState, ToolSession, ToolShape } from "../lib/types";

/** Longest text a browser-only tool accepts in its main box (it never leaves the device; this only protects the tab). */
export const MAX_TEXT = 2_000_000;
/** Pause before a live run: short for small inputs, longer for big ones so typing stays smooth. */
const liveDelay = (chars: number) => Math.min(400, 60 + Math.floor(chars / 4000));

const waitForPaint = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 120);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

/** Runs a tool engine and tracks its progress and result. */
export function useToolRunner(
  detail: ToolDetail,
  engine: ClientTool,
  shape: ToolShape,
  session: ToolSession,
  missingFiles: string | null,
): RunState {
  const { tool, definition } = detail;
  const fields = useMemo(() => definition.options ?? [], [definition.options]);

  const [output, setOutput] = useState<ClientToolOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [detailText, setDetailText] = useState<string | null>(null);
  const [doneSec, setDoneSec] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const seq = useRef(0);
  // Stops the engine's work, not just the display of its result.
  const aborter = useRef<AbortController | null>(null);
  useEffect(() => () => aborter.current?.abort(), [tool.slug]);

  // A different tool gets a clean slate.
  useEffect(() => {
    seq.current++;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setOutput(null);
    setError(null);
    setRunning(false);
    setDoneSec(null);
    setStale(false);
  }, [tool.slug]);

  const { t, locale } = useOptionalI18n();
  const vi = useMemo(() => ({ t, kh: locale === "kh" }), [t, locale]);
  const optReason = useMemo(() => validateOptions(fields, session.values, vi), [fields, session.values, vi]);
  const tooLong = session.text.length > MAX_TEXT;
  const reason = optReason ?? missingFiles;

  const execute = useCallback(
    async (live: boolean) => {
      const invalid = validateOptions(fields, session.values, vi);
      if (invalid) {
        seq.current++;
        setOutput(null);
        setDoneSec(null);
        setError(invalid);
        return;
      }
      const my = ++seq.current;
      aborter.current?.abort();
      const { signal } = (aborter.current = new AbortController());
      const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      setRunning(true);
      setStale(false);
      setError(null);
      setDetailText(null);
      setProgress(4);
      const ctrl = createSmoothProgress((pct) => setProgress(pct), { start: 4, ceiling: 92, intervalMs: 160 });
      try {
        if (!live) await waitForPaint();
        const res = await engine.run({
          text: session.text,
          options: withDefaults(fields, session.values),
          files: session.files,
          signal,
          onProgress: (pct, d) => {
            ctrl.set(pct);
            if (d !== undefined) setDetailText(d);
          },
        });
        ctrl.finish();
        if (my !== seq.current) return;
        const ms = Math.max(10, (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt);
        setDoneSec((ms / 1000).toFixed(ms < 1000 ? 2 : 1));
        setOutput(res);
      } catch (err) {
        ctrl.stop();
        if (my !== seq.current) return;
        setOutput(null);
        setDoneSec(null);
        // A live form tool runs on opening: "fill in a name" on a form nobody has touched is not an error to show.
        if (live && engine.hideTextInput && session.files.length === 0 && changedFields(fields, session.values).length === 0) return;
        setError(err instanceof Error ? err.message : runtimeT("engineErrors.common.processingFailed"));
      } finally {
        if (my === seq.current) {
          setRunning(false);
          setDetailText(null);
        }
      }
    },
    [engine, fields, session.files, session.text, session.values, vi],
  );

  // Live mode: re-run shortly after every change; clear when there is nothing to run.
  const liveOn = Boolean(engine.liveRun);
  // Optional files (min 0, e.g. a logo) never block a live run; required files do.
  const hasFiles = Boolean(shape.files && shape.files.min > 0);
  useEffect(() => {
    if (!liveOn) return;
    const nothingToRun = hasFiles ? session.files.length === 0 : !engine.hideTextInput && !session.text.trim();
    if (nothingToRun || validateOptions(fields, session.values, vi) || tooLong) {
      seq.current++;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setOutput(null);
      setError(null);
      setRunning(false);
      return;
    }
    const timer = window.setTimeout(() => void execute(true), liveDelay(session.text.length));
    return () => window.clearTimeout(timer);
  }, [liveOn, engine.hideTextInput, hasFiles, fields, session.text, session.files.length, session.values, tooLong, execute, vi]);

  // Manual mode: changing anything after a result marks it as out of date.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (!liveOn && output) setStale(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only an edit marks the result stale; a new result or a mode change must not
  }, [session.text, session.values, session.files]);

  // Clearing the files clears their result.
  useEffect(() => {
    if ((shape.files?.min ?? 0) > 0 && session.files.length === 0) {
      seq.current++;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setOutput(null);
      setError(null);
      setDoneSec(null);
      setStale(false);
      setRunning(false);
    }
  }, [shape.files, session.files.length]);

  const run = useCallback(() => void execute(false), [execute]);
  const cancel = useCallback(() => {
    seq.current++;
    aborter.current?.abort();
    setRunning(false);
    setDetailText(null);
  }, []);

  // Anything the user clears (resetAll) leaves no result behind in manual mode.
  const textEmpty = !session.text && session.files.length === 0;
  useEffect(() => {
    if (!liveOn && textEmpty) {
      seq.current++;
      aborter.current?.abort();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setOutput(null);
      setError(null);
      setStale(false);
      setDoneSec(null);
      setRunning(false);
    }
  }, [liveOn, textEmpty]);

  // Form tools keep their input in fields, so textEmpty never changes for them: Clear itself must drop the result.
  useEffect(() => {
    if (liveOn || !session.resetCount) return;
    seq.current++;
    aborter.current?.abort();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to the Clear button
    setOutput(null);
    setError(null);
    setStale(false);
    setDoneSec(null);
    setRunning(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new Clear, not a change of live mode
  }, [session.resetCount]);

  return {
    output,
    error,
    running,
    progress,
    detail: detailText,
    doneSec,
    stale,
    run,
    cancel,
    reason,
    tooLong,
  };
}
