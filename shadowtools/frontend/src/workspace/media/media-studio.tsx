"use client";

/* The studio layout for audio and video tools: a dark stage (player, timeline, files, result) beside a settings panel.
 * On a phone the settings open in a bottom sheet and Run sits in a bar under the stage. */
import { ArrowDown, ArrowUp, FileAudio, FileVideo, Plus, RefreshCw, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppButton,
  AppFileInput,
  AppTabs,
  AppSheet as Sheet,
  AppSheetContent as SheetContent,
  AppSheetDescription as SheetDescription,
  AppSheetHeader as SheetHeader,
  AppSheetTitle as SheetTitle,
} from "@/components/custom";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import { withDefaults, type OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { MAX_LOCAL_FILE_MB } from "../layouts/file-batch";
import { MOBILE_QUERY, useMediaQuery } from "../hooks/use-media-query";
import type { LayoutProps } from "../lib/types";
import { StatusContent } from "../panels/status-content";
import { ToolbarControls } from "../panels/toolbar";
import { WorkspaceShell } from "../shell/workspace-shell";
import { useObjectUrl } from "../viewers/file-preview";
import { configFor, type MediaConfig } from "./media-config";
import { effectsFor, fadeOf } from "./media-effects";
import { useMediaT } from "./media-i18n";
import { MediaStage, type MediaInfo, type StageSource } from "./media-player";
import { OptionsPanel, QuickControls, RunArea } from "./media-panel";
import { MediaResult, resultRows } from "./media-result";
import { mediaKindOfMime, rangeFromValues, sumSizes, switchRangeFile, valuesFromRange, withRanges, clockLabel } from "./media-utils";

type View = { kind: "original" } | { kind: "result"; idx: number };

/** Studio layout for audio and video tools. */
export function MediaStudio(props: LayoutProps) {
  const { detail, shape, session, runner, previewMode } = props;
  const { tool, definition } = detail;
  const cfg = configFor(tool.slug) as MediaConfig;
  const t = useMediaT();
  const { t: tt } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const fields = useMemo(() => definition.options ?? [], [definition.options]);

  const files = session.files;
  const rules = shape.files!;
  const [active, setActive] = useState(0);
  const idx = Math.min(active, Math.max(0, files.length - 1));
  const file = files[idx];
  const [view, setView] = useState<View>({ kind: "original" });
  const [sheet, setSheet] = useState(false);
  const [info, setInfo] = useState<MediaInfo>({});
  const [problem, setProblem] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const values = session.values;
  const effective = useMemo(() => withDefaults(fields, values), [fields, values]);
  const many = files.length > 1;

  // Every change to the options goes through here, so a trim tool with several files keeps each file's own part.
  const update = useCallback(
    (next: OptionValues) => {
      let out = next;
      if (next.fade !== values.fade && cfg.trim?.fades) out = { ...out, fade_in: undefined, fade_out: undefined };
      session.setValues(cfg.trim && files.length > 1 ? withRanges(out, files[idx], true) : out);
    },
    [cfg.trim, files, idx, session, values.fade],
  );

  // Two or more files on a trim tool: start recording each file's part right away.
  useEffect(() => {
    if (cfg.trim && files.length > 1 && !values.ranges && file) session.setValues(withRanges(values, file, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recording starts only when the number of files changes
  }, [files.length]);

  // A new file in the stage starts a clean info card.
  const fileKey = file ? `${file.name}|${file.size}|${file.lastModified}` : "";
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setInfo({});
  }, [fileKey]);
  useEffect(() => {
    if (files.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setView({ kind: "original" });
      setActive(0);
    }
  }, [files.length]);

  // A finished run shows its result in the stage.
  const rows = useMemo(() => resultRows(runner.output, files, Boolean(cfg.merge)), [runner.output, files, cfg.merge]);
  const resultKey = runner.output;
  useEffect(() => {
    if (runner.output && rows.length > 0) {
      const first = Math.max(
        0,
        rows.findIndex((r) => r.blob),
      );
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setView({ kind: "result", idx: first });
    } else {
      setView({ kind: "original" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the view follows a new result, not the rows derived from it
  }, [resultKey]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (runner.stale) setView({ kind: "original" });
  }, [runner.stale]);

  const url = useObjectUrl(file ?? null);
  const row = view.kind === "result" ? rows[view.idx] : undefined;
  const resultUrl = useObjectUrl(row?.blob ?? null);
  const source: StageSource | null = useMemo(() => {
    if (view.kind === "result" && row?.blob && resultUrl) {
      const kind = mediaKindOfMime(row.blob.type || row.item.mime || "", row.name);
      if (kind) return { url: resultUrl, kind, name: row.name, blob: row.blob };
    }
    if (file && url) return { url, kind: cfg.kind, name: file.name, blob: file };
    return null;
  }, [view, row, resultUrl, file, url, cfg.kind]);
  const original = !(view.kind === "result" && row?.blob);

  const trim = cfg.trim;
  const dur = info.duration ?? 0;
  const range = trim && original && dur > 0 ? rangeFromValues(trim, effective, dur) : null;
  const fade = trim?.fades ? fadeOf(effective) : null;
  const effects = useMemo(() => effectsFor(tool.slug, effective), [tool.slug, effective]);

  const onRange = useCallback(
    (s: number, e: number) => {
      if (trim && dur) update(valuesFromRange(trim, values, s, e, dur));
    },
    [trim, dur, update, values],
  );
  const onInfo = useCallback(
    (i: MediaInfo) => setInfo((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined)) })),
    [],
  );

  const selectFile = (i: number) => {
    if (i === idx) return;
    if (trim && many) session.setValues(switchRangeFile(values, file, files[i]));
    setActive(i);
    setView({ kind: "original" });
  };
  const removeFile = (i: number) => {
    const next = files.filter((_, k) => k !== i);
    session.setFiles(next);
    const to = Math.min(i < idx ? idx - 1 : idx, Math.max(0, next.length - 1));
    if (trim && next.length > 0 && i === idx) session.setValues(switchRangeFile(values, undefined, next[Math.min(to, next.length - 1)]));
    setActive(to);
  };
  const moveFile = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= files.length) return;
    const next = [...files];
    [next[i], next[j]] = [next[j], next[i]];
    session.setFiles(next);
    if (idx === i) setActive(j);
    else if (idx === j) setActive(i);
  };

  const accept = useMemo(() => rules.accept.map((a) => a.trim().toLowerCase()), [rules.accept]);
  const addFiles = (incoming: File[]) => {
    const problems: string[] = [];
    const ok: File[] = [];
    for (const f of incoming) {
      const dot = f.name.lastIndexOf(".");
      const ext = dot > 0 ? f.name.slice(dot).toLowerCase() : "";
      if (!accept.includes("*") && (!ext || !accept.includes(ext)))
        problems.push(tt("workspace.notSupported", { name: f.name, accept: accept.join(", ") }));
      else if (f.size === 0) problems.push(tt("workspace.emptyFile", { name: f.name }));
      else if (f.size > MAX_LOCAL_FILE_MB * 1024 * 1024) problems.push(tt("workspace.tooLarge", { name: f.name, mb: MAX_LOCAL_FILE_MB }));
      else ok.push(f);
    }
    if (ok.length > 0) {
      if (rules.max > 1) {
        const next = [...files, ...ok].slice(0, rules.max);
        if (files.length + ok.length > rules.max) problems.push(tt("workspace.tooManyFiles", { max: rules.max }));
        session.setFiles(next);
      } else {
        session.setFiles([ok[0]]);
        setActive(0);
        if (trim) session.setValues({ ...values, start: "", end: "", length: "", duration: "", ranges: "" });
      }
      setView({ kind: "original" });
    }
    setProblem(problems.length ? problems.join(" ") : null);
  };

  const outDuration = view.kind === "result" ? info.duration : undefined;

  const header = file ? (
    <div className="flex flex-wrap items-center gap-2" data-testid="media-header">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground" title={file.name}>
          {file.name}
        </p>
        <p className="flex flex-wrap gap-x-2 text-xs tabular-nums text-muted-foreground" data-testid="media-info">
          <span>{formatBytes(file.size)}</span>
          {original && info.duration ? <span>{clockLabel(info.duration)}</span> : null}
          {original && info.width && info.height ? (
            <span>
              {info.width} × {info.height}
            </span>
          ) : null}
          {original && info.sampleRate ? (
            <span>
              {(info.sampleRate / 1000).toFixed(info.sampleRate % 1000 ? 1 : 0)} kHz · {info.channels === 1 ? t("mono") : t("stereo")}
            </span>
          ) : null}
        </p>
      </div>
      {runner.output && (
        <AppTabs
          look="segmented"
          aria-label={t("viewing")}
          data-testid="ab-toggle"
          value={original ? "original" : "result"}
          onValueChange={(k) =>
            setView(
              k === "original"
                ? { kind: "original" }
                : {
                    kind: "result",
                    idx: Math.max(
                      0,
                      rows.findIndex((r) => r.blob),
                    ),
                  },
            )
          }
          items={(["original", "result"] as const).map((k) => ({
            value: k,
            label: t(k),
            disabled: k === "result" && rows.every((r) => !r.blob),
            "data-testid": `ab-${k}`,
          }))}
        />
      )}
      <AppFileInput
        ref={picker}
        tabIndex={-1}
        multiple={rules.max > 1}
        accept={accept.includes("*") ? undefined : accept.join(",")}
        onFiles={addFiles}
        data-testid="media-add-input"
      />
      {(rules.max > 1 ? files.length < rules.max : true) && (
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          disabled={runner.running}
          onClick={() => picker.current?.click()}
          className="border-border text-foreground hover:bg-accent"
          data-testid="media-add"
        >
          {rules.max > 1 ? <Plus aria-hidden /> : <RefreshCw aria-hidden />}
          {rules.max > 1 ? t("addFiles") : tt("workspace.replaceFile")}
        </AppButton>
      )}
      <AppButton
        type="button"
        variant="ghost"
        size="sm"
        disabled={runner.running}
        onClick={session.resetAll}
        className="text-muted-foreground hover:bg-accent hover:text-foreground"
        data-testid="workspace-clear"
      >
        <X aria-hidden />
        {tt("workspace.clear")}
      </AppButton>
    </div>
  ) : null;

  const rail =
    files.length > 1 || cfg.merge ? (
      <div className="space-y-1.5" data-testid="media-rail">
        {cfg.merge && <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("fileOrder")}</p>}
        <ul className={cn(cfg.merge ? "space-y-1" : "flex flex-wrap gap-1.5")}>
          {files.map((f, i) => {
            const on = i === idx;
            const Icon = cfg.kind === "video" ? FileVideo : FileAudio;
            return (
              <li
                key={`${f.name}-${f.size}-${i}`}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs",
                  on ? "border-primary bg-selected text-selected-foreground" : "border-border bg-card",
                  cfg.merge ? "w-full" : "max-w-[16rem]",
                )}
                data-testid={`media-file-${i}`}
              >
                {cfg.merge && <span className="w-4 text-center tabular-nums text-muted-foreground">{i + 1}</span>}
                <AppButton
                  bare
                  type="button"
                  onClick={() => selectFile(i)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-current={on}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-foreground" title={f.name}>
                    {f.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{formatBytes(f.size)}</span>
                </AppButton>
                {cfg.merge && (
                  <>
                    <AppButton
                      bare
                      type="button"
                      aria-label={t("moveEarlier")}
                      title={t("moveEarlier")}
                      disabled={i === 0 || runner.running}
                      onClick={() => moveFile(i, -1)}
                      className="grid h-[var(--control-sm)] w-[var(--control-sm)] place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                      data-testid={`media-up-${i}`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                    </AppButton>
                    <AppButton
                      bare
                      type="button"
                      aria-label={t("moveLater")}
                      title={t("moveLater")}
                      disabled={i === files.length - 1 || runner.running}
                      onClick={() => moveFile(i, 1)}
                      className="grid h-[var(--control-sm)] w-[var(--control-sm)] place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                      data-testid={`media-down-${i}`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                    </AppButton>
                  </>
                )}
                <AppButton
                  bare
                  type="button"
                  aria-label={`${t("remove")} ${f.name}`}
                  title={t("remove")}
                  disabled={runner.running}
                  onClick={() => removeFile(i)}
                  className="grid h-[var(--control-sm)] w-[var(--control-sm)] place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                  data-testid={`media-remove-${i}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </AppButton>
              </li>
            );
          })}
        </ul>
        {cfg.merge && files.length > 0 && (
          <p className="text-xs tabular-nums text-muted-foreground">
            {t("clips", { count: files.length })} · {formatBytes(sumSizes(files))}
          </p>
        )}
      </div>
    ) : null;

  const empty = (
    <div className="m-auto w-full max-w-xl rounded-2xl bg-card p-4 text-card-foreground" data-testid="media-empty">
      <FileDropzone
        label={rules.label || tt("workspace.selectLocalFile", { accept: rules.accept.join(", ") })}
        accept={rules.accept}
        max={rules.max}
        files={files}
        onChange={session.setFiles}
        disabled={runner.running}
        maxFileMb={MAX_LOCAL_FILE_MB}
        testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
      />
      <p className="mt-3 text-center text-xs text-muted-foreground">{cfg.merge ? t("nothingYetMerge") : t("nothingYet")}</p>
    </div>
  );

  const keepLen = range ? range.end - range.start : dur;
  const panelBody = (
    <div className="space-y-4" data-testid="media-panel-body">
      {file && <QuickControls t={t} cfg={cfg} values={values} onChange={update} disabled={runner.running} keepLength={keepLen} />}
      <OptionsPanel props={props} values={values} onChange={update} />
    </div>
  );

  const stage = (
    <div
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto bg-background p-3 text-foreground sm:p-4"
      data-testid="media-studio"
      data-slug={tool.slug}
    >
      {files.length === 0 ? (
        empty
      ) : (
        <>
          {header}
          {problem && (
            <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning" role="alert">
              {problem}
            </p>
          )}
          {rail}
          {source && (
            <div className="flex min-h-[440px] flex-1 flex-col">
              <MediaStage
                key={`${source.url}`}
                t={t}
                source={source}
                original={original}
                effects={effects}
                trim={trim}
                range={range}
                onRange={onRange}
                fade={
                  fade && range
                    ? {
                        inSec: Math.min(fade.inSec, range.end - range.start),
                        outSec: Math.min(fade.outSec, range.end - range.start),
                        onChange: (i, o) => update({ ...values, fade_in: i, fade_out: o }),
                      }
                    : null
                }
                disabled={runner.running}
                onInfo={onInfo}
              />
            </div>
          )}
          {runner.output && rows.length > 0 && (
            <MediaResult
              t={t}
              tt={tt}
              output={runner.output}
              rows={rows}
              selected={view.kind === "result" ? view.idx : 0}
              onSelect={(i) => setView({ kind: "result", idx: i })}
              viewing={view.kind === "result"}
              doneSec={runner.doneSec}
              outDuration={outDuration}
            />
          )}
        </>
      )}
    </div>
  );

  const body = mobile ? (
    <div className="flex h-full min-h-0 flex-col">
      {stage}
      <div className="flex shrink-0 items-center gap-2 border-t border-border/70 bg-toolbar p-2" data-testid="mobile-bar">
        <AppButton
          type="button"
          variant="outline"
          leftIcon={<SlidersHorizontal className="h-4 w-4" />}
          onClick={() => setSheet(true)}
          data-testid="options-button"
        >
          {tt("studio.options")}
          {session.changedCount > 0 && (
            <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs font-medium text-primary-foreground">
              {session.changedCount}
            </span>
          )}
        </AppButton>
        {runner.running ? (
          <AppButton
            type="button"
            variant="outline"
            className="flex-1"
            leftIcon={<X className="h-4 w-4" />}
            onClick={runner.cancel}
            data-testid="workspace-cancel"
          >
            {tt("studio.cancel")} {Math.round(runner.progress)}%
          </AppButton>
        ) : (
          <AppButton
            type="button"
            className="flex-1"
            disabled={Boolean(runner.reason) || runner.tooLong}
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={runner.run}
            data-testid="workspace-run"
          >
            {files.length > 1 && !cfg.merge ? `${tt("workspace.run")} (${files.length})` : tt("workspace.run")}
          </AppButton>
        )}
      </div>
      {runner.error && !runner.running && (
        <p
          className="border-t border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          role="alert"
          data-testid="run-error"
        >
          {runner.error}
        </p>
      )}
      {runner.running && (
        <p className="border-t border-border/70 bg-toolbar px-3 py-1 text-xs text-muted-foreground">
          {runner.detail ?? tt("workspace.processing")}
        </p>
      )}
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto" data-testid="options-sheet">
          <SheetHeader>
            <SheetTitle>{tt("studio.options")}</SheetTitle>
            <SheetDescription className="sr-only">{tt("studio.optionsHelp")}</SheetDescription>
          </SheetHeader>
          <div className="pt-3">{panelBody}</div>
          <div className="pt-4">
            <AppButton type="button" className="w-full" onClick={() => setSheet(false)} data-testid="options-done">
              {tt("studio.done")}
            </AppButton>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  ) : (
    <div className="flex h-full min-h-0">
      {stage}
      <aside
        className="flex w-72 shrink-0 flex-col border-l border-border/70 bg-background lg:w-80"
        aria-label={t("settings")}
        data-testid="media-panel"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {files.length > 0 ? (
            panelBody
          ) : (
            <p className="text-xs text-muted-foreground">{cfg.merge ? t("nothingYetMerge") : t("nothingYet")}</p>
          )}
        </div>
        <RunArea props={props} runLabelCount={files.length > 1 && !cfg.merge ? files.length : 1} />
      </aside>
    </div>
  );

  return (
    <WorkspaceShell
      slug={tool.slug}
      title={tool.name}
      toolbar={<ToolbarControls {...props} shape={{ ...shape, optionFields: [] }} />}
      input={null}
      output={null}
      inputLabel={tt("studio.files")}
      outputLabel={tt("studio.output")}
      status={<StatusContent {...props} />}
      mobilePane="input"
      onMobilePane={() => undefined}
      single={body}
      previewMode={previewMode}
    />
  );
}
