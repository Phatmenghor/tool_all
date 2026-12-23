"use client";

/* The image studio: a dark full-screen canvas for every image tool. Stage (zoom, pan, fit, before / after), a thin tool rail, an options panel with live preview of the tool's own engine, a filmstrip of inputs and one-click download. */
import {
  AlertTriangle,
  Archive,
  Crop,
  Download,
  FileOutput,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Maximize,
  Minus,
  PaintBucket,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Scaling,
  SlidersHorizontal,
  SunMedium,
  Trash2,
  Type,
  Upload,
  Wand2,
  Blend,
  ScanSearch,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppButton, AppFileInput, AppToggleButton } from "@/components/custom";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import type { OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ROUTES } from "@/constants/app-routes/routes";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import { MOBILE_QUERY, useMediaQuery } from "../hooks/use-media-query";
import type { LayoutProps } from "../lib/types";
import { ToolbarControls } from "../panels/toolbar";
import { WorkspaceShell, type MobilePane } from "../shell/workspace-shell";
import { ImageCompare } from "./image-compare";
import { StudioControls, eff } from "./image-controls";
import { ImageCropBox } from "./image-crop-box";
import { useDisplayImage, type DisplayImage } from "./image-display";
import { ImageFilmstrip } from "./image-filmstrip";
import { usePreviewRun } from "./image-preview-run";
import { MAX_STUDIO_FILES, imageToolConfig, resolveSections, type SectionId } from "./image-tool-config";
import { CropExtras, ResizeExtras, StripExtras } from "./image-tool-extras";
import { clamp, cropRectFromValues, cropValuesFromRect, fitAspect, formatPercent, type CropUnit, type Rect } from "./image-view-math";
import { StageViewport, type StageApi } from "./stage-viewport";

/** Same cap the file picker used before. */
const MAX_FILE_MB = 200;

const SECTION_ICON: Record<SectionId, LucideIcon> = {
  settings: SlidersHorizontal,
  size: Scaling,
  crop: Crop,
  transform: RotateCw,
  adjust: SunMedium,
  filter: Wand2,
  effects: Blend,
  output: FileOutput,
  text: Type,
  look: Palette,
  layout: LayoutGrid,
  background: PaintBucket,
};

type ViewMode = "before" | "compare" | "after";

const sheetMetrics = (frames: { size: number }[]) => {
  const pad = 28;
  const w = pad + frames.reduce((n, f) => n + f.size + pad, 0);
  const h = Math.max(...frames.map((f) => f.size)) + pad * 2 + 22;
  return { w, h, pad };
};

/** Layout for image tools: stage, filmstrip and option panel. */
export function ImageStudioLayout(props: LayoutProps) {
  const { detail, engine, shape, session, runner, previewMode } = props;
  const { t, locale } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [mobilePane, setMobilePane] = useState<MobilePane>("input");
  const { tool, definition } = detail;
  const slug = tool.slug;
  const fields = useMemo(() => definition.options ?? [], [definition.options]);
  const cfg = imageToolConfig(slug);
  const sections = useMemo(() => resolveSections(cfg, fields), [cfg, fields]);
  const rules = shape.files!;
  const maxFiles = Math.min(rules.max, MAX_STUDIO_FILES);
  const files = session.files;
  const collage = cfg.kind === "collage";
  const crop = cfg.kind === "crop";

  const [sel, setSel] = useState(0);
  const [sectionId, setSectionId] = useState<SectionId | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("compare");
  const [comparePos, setComparePos] = useState(50);
  const [aspect, setAspect] = useState<{ id: string; ratio: number | null }>({ id: "free", ratio: null });
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [zoom, setZoom] = useState({ scale: 1, fitted: true });
  const [dragOver, setDragOver] = useState(false);
  const stageApi = useRef<StageApi>(null);
  const picker = useRef<HTMLInputElement>(null);

  const selIdx = clamp(sel, 0, Math.max(0, files.length - 1));
  const selected = files[selIdx] ?? null;
  const section = sections.find((s) => s.id === sectionId) ?? sections[0];

  // Files ---------------------------------------------------------------------------------------------------------
  const addFiles = useCallback(
    (incoming: File[]) => {
      const accept = rules.accept.map((a) => a.trim().toLowerCase());
      const problems: string[] = [];
      const ok: File[] = [];
      for (const f of incoming) {
        const dot = f.name.lastIndexOf(".");
        const ext = dot > 0 ? f.name.slice(dot).toLowerCase() : "";
        if (!ext || !accept.includes(ext)) problems.push(t("workspace.notSupported", { name: f.name, accept: accept.join(", ") }));
        else if (f.size === 0) problems.push(t("workspace.emptyFile", { name: f.name }));
        else if (f.size > MAX_FILE_MB * 1024 * 1024) problems.push(t("workspace.tooLarge", { name: f.name, mb: MAX_FILE_MB }));
        else ok.push(f);
      }
      const next = maxFiles > 1 ? [...files, ...ok] : ok.length > 0 ? ok.slice(0, 1) : files;
      if (next.length > maxFiles) problems.push(t("workspace.tooManyFiles", { max: maxFiles }));
      setProblem(problems.length ? problems.join(" ") : null);
      if (next !== files) {
        session.setFiles(next.slice(0, maxFiles));
        if (maxFiles > 1 && ok.length > 0 && files.length > 0) setSel(files.length);
        else setSel(0);
      }
    },
    [files, maxFiles, rules.accept, session, t],
  );

  const removeFile = (i: number) => {
    session.setFiles(files.filter((_, k) => k !== i));
    setSel((s) => (s > i || (s === i && i === files.length - 1) ? Math.max(0, s - 1) : s));
  };
  const moveFile = (from: number, to: number) => {
    const next = [...files];
    const [f] = next.splice(from, 1);
    next.splice(to, 0, f);
    session.setFiles(next);
    setSel(to);
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (tgt && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName) && (tgt as HTMLInputElement).type !== "range") return;
      const pasted = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (pasted.length === 0) return;
      e.preventDefault();
      addFiles(
        pasted.map((f, i) =>
          /\.[a-z0-9]+$/i.test(f.name) ? f : new File([f], `pasted-${i + 1}.${f.type.split("/")[1] || "png"}`, { type: f.type }),
        ),
      );
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  // Live preview --------------------------------------------------------------------------------------------------
  const previewFiles = useMemo(() => (collage ? files : selected ? [selected] : []), [collage, files, selected]);
  const pr = usePreviewRun({
    engine,
    slug,
    fields,
    values: session.values,
    files: previewFiles,
    enabled: previewFiles.length >= Math.max(1, rules.min),
  });
  const orig = useDisplayImage(collage ? null : selected, selected?.name);
  const res = useDisplayImage(pr.result?.blob, pr.result?.name);
  const resImg = res.image;
  const ico = Boolean(resImg?.frames);
  const isZip = pr.result?.mime === "application/zip";

  const compareOk = !collage && !crop && Boolean(resImg) && !ico && Boolean(orig.image);
  let mode: ViewMode = collage ? "after" : viewMode;
  if (mode === "compare" && !compareOk) mode = crop ? "before" : ico ? "after" : "before";
  if (mode === "after" && !resImg) mode = "before";
  if (mode === "before" && !orig.image && resImg) mode = "after";

  const origDims = orig.image ? { w: orig.image.width, h: orig.image.height } : null;
  const resDims = resImg && !ico ? { w: resImg.width, h: resImg.height } : null;

  // Crop ----------------------------------------------------------------------------------------------------------
  const cropValues = {
    unit: eff(fields.find((f) => f.name === "unit") ?? { name: "unit", label: "", type: "select", default: "percent" }, session.values),
    x: session.values.x,
    y: session.values.y,
    width: session.values.width,
    height: session.values.height,
  };
  const cropRect: Rect | null = crop && origDims ? cropRectFromValues(cropValues, origDims) : null;
  const setCropRect = (rect: Rect) => {
    if (!origDims) return;
    const unit = (String(cropValues.unit) === "pixels" ? "pixels" : "percent") as CropUnit;
    session.setValues({ ...session.values, ...cropValuesFromRect(rect, unit, origDims) });
  };
  const onAspect = (id: string, ratio: number | null) => {
    setAspect({ id, ratio });
    if (ratio && cropRect && origDims) setCropRect(fitAspect(cropRect, ratio, origDims));
  };
  const resetCrop = () => session.setValues({ ...session.values, x: undefined, y: undefined, width: undefined, height: undefined });
  useEffect(() => setAspect({ id: "free", ratio: null }), [selected]);

  // Downloads -----------------------------------------------------------------------------------------------------
  const saveResult = () => {
    if (!pr.result) return;
    try {
      saveBlobAs(pr.result.blob, pr.result.name);
    } catch {
      toast.error(t("imageStudio.nothingToDownload"));
    }
  };
  const [zipPending, setZipPending] = useState(false);
  const sawRunning = useRef(false);
  const out = runner.output;
  useEffect(() => {
    if (!zipPending) return;
    if (runner.running) {
      sawRunning.current = true;
      return;
    }
    if (!sawRunning.current) return;
    sawRunning.current = false;
    setZipPending(false);
    if (out?.file && !runner.error) {
      try {
        saveBlobAs(
          out.file.content instanceof Blob ? out.file.content : new Blob([out.file.content], { type: out.file.mime }),
          out.file.name,
        );
      } catch {
        toast.error(t("imageStudio.nothingToDownload"));
      }
    }
  }, [zipPending, runner.running, runner.error, out, t]);
  const downloadAll = () => {
    if (out?.file && !runner.stale && !runner.running) {
      try {
        saveBlobAs(
          out.file.content instanceof Blob ? out.file.content : new Blob([out.file.content], { type: out.file.mime }),
          out.file.name,
        );
      } catch {
        toast.error(t("imageStudio.nothingToDownload"));
      }
      return;
    }
    sawRunning.current = false;
    setZipPending(true);
    runner.run();
  };
  const batchItems = out?.items && out.items.length === files.length ? out.items : undefined;
  const multi = files.length > 1 && !collage;

  // Readouts ------------------------------------------------------------------------------------------------------
  const origBytes = collage ? files.reduce((n, f) => n + f.size, 0) : (selected?.size ?? 0);
  const resBytes = pr.result?.size ?? null;
  const delta = resBytes !== null && origBytes > 0 && !collage ? resBytes / origBytes - 1 : null;
  const busy = pr.running || runner.running;
  const disabledAll = files.length === 0;

  // Stage ---------------------------------------------------------------------------------------------------------
  const empty = files.length === 0;
  const base: DisplayImage | null = mode === "after" ? resImg : (orig.image ?? resImg);
  const dims = base ? (ico && mode === "after" ? sheetMetrics(base.frames!) : { w: base.width, h: base.height }) : null;
  const sheet = ico && mode === "after" && base?.frames ? sheetMetrics(base.frames) : null;

  const renderStage = (scale: number) => {
    const pix = scale >= 3;
    const checker: React.CSSProperties = { backgroundSize: `${16 / scale}px ${16 / scale}px` };
    const imgCls = cn("absolute inset-0 h-full w-full object-contain", pix && "[image-rendering:pixelated]");
    if (sheet && base?.frames) {
      return (
        <div className="absolute inset-0 bg-[#171a20]" style={{ padding: sheet.pad }}>
          <div className="flex h-full items-end gap-[28px]" data-testid="ico-sheet">
            {base.frames.map((f) => (
              <figure key={f.size} className="flex flex-col items-center gap-1" style={{ width: f.size }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={f.url}
                  alt={`${f.size}×${f.size}`}
                  width={f.size}
                  height={f.size}
                  draggable={false}
                  className="bg-[repeating-conic-gradient(#2a2d34_0%_25%,#1d2026_0%_50%)] bg-[length:8px_8px] [image-rendering:pixelated]"
                />
                <figcaption className="whitespace-nowrap text-[13px] text-zinc-300">
                  {f.size}×{f.size}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      );
    }
    return (
      <div
        className="absolute inset-0 bg-[repeating-conic-gradient(#2a2d34_0%_25%,#1d2026_0%_50%)] shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_12px_40px_rgba(0,0,0,0.5)]"
        style={checker}
      >
        {mode === "compare" && orig.image && resImg ? (
          <ImageCompare
            beforeUrl={orig.image.url}
            afterUrl={resImg.url}
            position={comparePos}
            onPosition={setComparePos}
            scale={scale}
            beforeLabel={t("imageStudio.before")}
            afterLabel={t("imageStudio.after")}
            pixelated={pix}
          />
        ) : mode === "after" && resImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={resImg.url} alt={t("imageStudio.after")} draggable={false} className={imgCls} data-testid="stage-after" />
        ) : base ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={base.url} alt={t("imageStudio.before")} draggable={false} className={imgCls} data-testid="stage-before" />
            {crop && cropRect && origDims && (
              <ImageCropBox
                rect={cropRect}
                image={origDims}
                aspect={aspect.ratio}
                scale={scale}
                onChange={setCropRect}
                label={t("imageStudio.cropBox")}
              />
            )}
          </>
        ) : null}
      </div>
    );
  };

  const modeButtons: { id: ViewMode; label: string; disabled: boolean }[] = crop
    ? [
        { id: "before", label: t("imageStudio.cropMode"), disabled: false },
        { id: "after", label: t("imageStudio.result"), disabled: !resImg },
      ]
    : ico
      ? [
          { id: "before", label: t("imageStudio.original"), disabled: !orig.image },
          { id: "after", label: t("imageStudio.icons"), disabled: false },
        ]
      : [
          { id: "before", label: t("imageStudio.before"), disabled: !orig.image },
          { id: "compare", label: t("imageStudio.compare"), disabled: !compareOk },
          { id: "after", label: t("imageStudio.after"), disabled: !resImg },
        ];

  const stage = (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[#0b0d11]">
      {empty ? (
        <EmptyStage
          rules={rules}
          maxFiles={maxFiles}
          previewMode={previewMode}
          tool={{ catalogSlug: tool.catalogSlug, slug, name: tool.name }}
          onFiles={addFiles}
          onBrowse={() => picker.current?.click()}
          problem={problem}
          files={files}
          setFiles={session.setFiles}
          min={rules.min}
        />
      ) : (
        <>
          {dims ? (
            <StageViewport
              width={dims.w}
              height={dims.h}
              resetKey={`${selected?.name}|${mode}|${ico}`}
              label={t("imageStudio.stage")}
              apiRef={stageApi}
              onScale={(scale, fitted) => setZoom((z) => (z.scale === scale && z.fitted === fitted ? z : { scale, fitted }))}
              className="min-h-0 flex-1"
            >
              {renderStage}
            </StageViewport>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center text-sm text-zinc-400" aria-live="polite">
              {pr.error ? null : <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {pr.error ?? t("imageStudio.preparing")}
            </div>
          )}
          {/* overlays */}
          <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-col items-center gap-2 px-2">
            {!collage && (
              <div
                role="group"
                aria-label={t("imageStudio.view")}
                className="pointer-events-auto flex rounded-lg border border-white/10 bg-black/60 p-0.5 backdrop-blur"
                data-testid="view-modes"
              >
                {modeButtons.map((m) => (
                  <AppToggleButton
                    key={m.id}
                    type="button"
                    disabled={m.disabled}
                    active={mode === m.id}
                    data-testid={`view-${m.id}`}
                    onClick={() => setViewMode(m.id)}
                    className={cn(
                      "min-h-8 rounded-md px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-40",
                      mode === m.id ? "bg-white text-zinc-900" : "text-zinc-200 hover:bg-white/10",
                    )}
                  >
                    {m.label}
                  </AppToggleButton>
                ))}
              </div>
            )}
            {pr.error && dims && (
              <p
                role="alert"
                className="pointer-events-auto flex max-w-full items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/80 px-3 py-2 text-xs text-red-100 backdrop-blur"
                data-testid="preview-error"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {pr.error}
              </p>
            )}
            {isZip && !pr.error && (
              <p
                className="pointer-events-auto rounded-lg border border-white/10 bg-black/65 px-3 py-1.5 text-xs text-zinc-200 backdrop-blur"
                data-testid="zip-note"
              >
                {t("imageStudio.framesZip")}
              </p>
            )}
            {problem && (
              <p
                role="alert"
                className="pointer-events-auto rounded-lg border border-amber-500/40 bg-amber-950/80 px-3 py-1.5 text-xs text-amber-100 backdrop-blur"
                data-testid="file-problem"
              >
                {problem}
              </p>
            )}
          </div>
          {pr.running && (
            <span
              className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] text-zinc-200 backdrop-blur"
              data-testid="preview-busy"
            >
              <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {t("imageStudio.updating")}
            </span>
          )}
          {dims && (
            <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
              <div
                className="pointer-events-auto flex items-center rounded-lg border border-white/10 bg-black/60 p-0.5 text-zinc-100 backdrop-blur"
                role="group"
                aria-label={t("imageStudio.zoom")}
                data-testid="zoom-controls"
              >
                <ZoomBtn label={t("imageStudio.zoomOut")} onClick={() => stageApi.current?.zoomBy(1 / 1.25)}>
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </ZoomBtn>
                <span className="min-w-12 text-center text-xs tabular-nums" data-testid="zoom-level" aria-live="off">
                  {formatPercent(zoom.scale)}
                </span>
                <ZoomBtn label={t("imageStudio.zoomIn")} onClick={() => stageApi.current?.zoomBy(1.25)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </ZoomBtn>
                <ZoomBtn label={t("imageStudio.fit")} onClick={() => stageApi.current?.fit()} active={zoom.fitted} testId="zoom-fit">
                  <Maximize className="h-4 w-4" aria-hidden="true" />
                </ZoomBtn>
                <ZoomBtn label={t("imageStudio.actualSize")} onClick={() => stageApi.current?.actual()} testId="zoom-actual">
                  <ScanSearch className="h-4 w-4" aria-hidden="true" />
                </ZoomBtn>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );

  const sectionLabel = (id: SectionId) => t(`imageStudio.sec.${id}`);

  const controls = section ? (
    <div className="space-y-4" data-testid="studio-controls">
      {crop && <CropExtras aspectId={aspect.id} onAspect={onAspect} orig={origDims} cropRect={cropRect} onResetCrop={resetCrop} />}
      {cfg.kind === "resize" && (
        <ResizeExtras fields={fields} values={session.values} setValues={session.setValues as (v: OptionValues) => void} orig={origDims} />
      )}
      {cfg.kind === "strip" && <StripExtras file={selected} />}
      <StudioControls
        fields={fields}
        names={section.fields}
        values={session.values}
        onChange={session.setValue}
        variants={cfg.variants}
        disabled={false}
      />
    </div>
  ) : null;

  const readout = (
    <Readout
      origBytes={origBytes}
      origDims={origDims}
      resBytes={resBytes}
      resDims={resDims}
      delta={delta}
      summary={pr.result?.summary}
      name={pr.result?.name}
      running={pr.running}
      error={!resImg && !isZip ? pr.error : null}
      collage={collage}
      count={files.length}
      ico={ico}
    />
  );

  const downloads = (
    <div className="space-y-2" data-testid="studio-downloads">
      <AppButton
        type="button"
        className="w-full"
        size="lg"
        disabled={!pr.result || pr.running}
        leftIcon={<Download className="h-4 w-4" />}
        onClick={saveResult}
        data-testid="studio-download"
      >
        {multi ? t("imageStudio.downloadThis") : t("imageStudio.download")}
        {pr.result ? ` · ${formatBytes(pr.result.size)}` : ""}
      </AppButton>
      {multi && (
        <AppButton
          type="button"
          variant="outline"
          className="w-full border-white/15 bg-transparent text-zinc-100 hover:bg-white/10 hover:text-white"
          size="lg"
          loading={runner.running}
          loadingText={t("workspace.processing")}
          disabled={Boolean(runner.reason)}
          leftIcon={<Archive className="h-4 w-4" />}
          onClick={downloadAll}
          data-testid="studio-download-all"
        >
          {t("imageStudio.downloadAll", { count: files.length })}
        </AppButton>
      )}
      {multi && runner.stale && out && <p className="text-[11px] text-amber-400">{t("imageStudio.outOfDate")}</p>}
      {multi && runner.error && (
        <p role="alert" className="text-[11px] text-red-400">
          {runner.error}
        </p>
      )}
    </div>
  );

  const header = (
    <div className="flex items-center justify-between gap-2">
      <h3 className="min-w-0 truncate text-sm font-semibold text-zinc-100">{section ? sectionLabel(section.id) : ""}</h3>
      <AppButton
        bare
        type="button"
        onClick={session.resetOptions}
        disabled={session.changedCount === 0}
        data-testid="studio-reset"
        className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs text-zinc-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-40"
      >
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
        {t("studio.reset")}
        {session.changedCount > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{session.changedCount}</span>
        )}
      </AppButton>
    </div>
  );

  const sectionTabs = sections.length > 1 && (
    <div role="tablist" aria-label={t("imageStudio.panels")} className="flex gap-1 overflow-x-auto" data-testid="section-tabs">
      {sections.map((s) => {
        const Icon = SECTION_ICON[s.id];
        const on = s.id === section?.id;
        return (
          <AppToggleButton
            key={s.id}
            type="button"
            role="tab"
            active={on}
            data-testid={`section-tab-${s.id}`}
            onClick={() => setSectionId(s.id)}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              on ? "bg-primary/20 text-white" : "text-zinc-400 hover:bg-white/10",
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {sectionLabel(s.id)}
          </AppToggleButton>
        );
      })}
    </div>
  );

  const filmstrip = !empty && (
    <ImageFilmstrip
      files={files}
      selected={selIdx}
      onSelect={setSel}
      onRemove={removeFile}
      onMove={collage ? moveFile : undefined}
      onAdd={files.length < maxFiles ? () => picker.current?.click() : undefined}
      items={batchItems}
      stale={runner.stale}
      all={collage}
    />
  );

  const hiddenPicker = (
    <AppFileInput
      ref={picker}
      multiple={maxFiles > 1}
      accept={rules.accept.join(",")}
      tabIndex={-1}
      aria-label={t("imageStudio.chooseImages")}
      data-testid="studio-file-input"
      onFiles={addFiles}
    />
  );

  const statusBar = (
    <>
      <span className="inline-flex items-center gap-1.5" data-testid="studio-status">
        {busy ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
            <span className="text-primary">
              {runner.running ? (runner.detail ?? t("workspace.processing")) : t("imageStudio.updating")}
            </span>
          </>
        ) : pr.error ? (
          <span className="text-destructive">{t("studio.status.error")}</span>
        ) : pr.result ? (
          <span className="text-emerald-700 dark:text-emerald-400">{t("studio.status.done")}</span>
        ) : (
          <span>{t("studio.status.ready")}</span>
        )}
      </span>
      {files.length > 0 && (
        <span className="hidden tabular-nums sm:inline">
          {files.length} {t("studio.status.files")} · {formatBytes(files.reduce((n, f) => n + f.size, 0))}
        </span>
      )}
      {base && (
        <span className="tabular-nums">
          {ico && mode === "after" ? t("imageStudio.nSizes", { count: base.frames?.length ?? 0 }) : `${base.width} × ${base.height}`}
        </span>
      )}
      <span className="ml-auto flex items-center gap-3 tabular-nums">
        {resBytes !== null && (
          <span data-testid="status-output-size">
            {formatBytes(origBytes)} → {formatBytes(resBytes)}
          </span>
        )}
        {pr.ms !== null && !busy && <span data-testid="status-time">{(pr.ms / 1000).toFixed(pr.ms < 1000 ? 2 : 1)}s</span>}
      </span>
    </>
  );

  const rail = (
    <nav
      aria-label={t("imageStudio.tools")}
      className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-white/[0.07] bg-[#0f1217] py-2"
      data-testid="tool-rail"
    >
      {sections.map((s) => {
        const Icon = SECTION_ICON[s.id];
        const on = s.id === section?.id;
        return (
          <AppToggleButton
            key={s.id}
            type="button"
            active={on}
            title={sectionLabel(s.id)}
            data-testid={`rail-${s.id}`}
            onClick={() => setSectionId(s.id)}
            className={cn(
              "flex h-11 w-11 flex-col items-center justify-center gap-0.5 rounded-lg text-[9px] leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              on ? "bg-primary/25 text-white" : "text-zinc-400 hover:bg-white/10 hover:text-white",
            )}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="max-w-full truncate px-0.5">{sectionLabel(s.id)}</span>
          </AppToggleButton>
        );
      })}
      <div className="mt-auto flex flex-col items-center gap-1">
        {files.length < maxFiles && (
          <AppButton
            bare
            type="button"
            title={t("imageStudio.addImages")}
            aria-label={t("imageStudio.addImages")}
            data-testid="rail-add"
            onClick={() => picker.current?.click()}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <ImagePlus className="h-[18px] w-[18px]" aria-hidden="true" />
          </AppButton>
        )}
        <AppButton
          bare
          type="button"
          title={t("imageStudio.clearAll")}
          aria-label={t("imageStudio.clearAll")}
          data-testid="rail-clear"
          disabled={disabledAll}
          onClick={() => {
            session.resetAll();
            setProblem(null);
            setSel(0);
          }}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/20 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-30"
        >
          <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
        </AppButton>
      </div>
    </nav>
  );

  const body = mobile ? (
    <div className="flex h-full min-h-0 flex-col">
      {stage}
      <div className="shrink-0 border-t border-white/[0.07] bg-[#11141a]">
        {!empty && <div className="px-3 py-1.5">{readout}</div>}
        {optionsOpen && !empty && (
          <div className="max-h-[36dvh] space-y-3 overflow-y-auto border-t border-white/[0.07] px-3 py-3" data-testid="options-sheet">
            {sectionTabs}
            {header}
            {controls}
          </div>
        )}
      </div>
      {!optionsOpen && filmstrip}
      {!empty && (
        <div className="flex shrink-0 items-center gap-2 border-t border-white/[0.07] bg-[#0f1217] px-3 py-2">
          <AppButton
            bare
            type="button"
            onClick={() => setOptionsOpen((o) => !o)}
            aria-expanded={optionsOpen}
            data-testid="mobile-options"
            className={cn(
              "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              optionsOpen ? "border-primary bg-primary/20 text-white" : "border-white/15 text-zinc-100",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {t("studio.options")}
            {session.changedCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                {session.changedCount}
              </span>
            )}
          </AppButton>
          <AppButton
            bare
            type="button"
            aria-label={t("imageStudio.addImages")}
            onClick={() => picker.current?.click()}
            disabled={files.length >= maxFiles}
            className="inline-flex min-h-11 w-11 items-center justify-center rounded-lg border border-white/15 text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-40"
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          </AppButton>
          <AppButton
            type="button"
            className="min-h-11 flex-1"
            disabled={!pr.result || pr.running}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={multi ? downloadAll : saveResult}
            data-testid="studio-download-mobile"
          >
            {multi ? t("imageStudio.zip") : t("imageStudio.download")}
          </AppButton>
        </div>
      )}
    </div>
  ) : (
    <div className="flex h-full min-h-0">
      {rail}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {stage}
        {filmstrip}
      </div>
      <aside
        className="flex w-[17.5rem] shrink-0 flex-col border-l border-white/[0.07] bg-[#13161c] lg:w-80"
        aria-label={t("studio.options")}
        data-testid="studio-inspector"
      >
        <div className="space-y-3 border-b border-white/[0.07] px-3 py-3">
          {header}
          {sectionTabs}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {empty ? <p className="text-xs leading-relaxed text-zinc-400">{t("imageStudio.emptyHint")}</p> : controls}
        </div>
        {!empty && (
          <div className="space-y-3 border-t border-white/[0.07] bg-[#0f1217] px-3 py-3">
            {readout}
            {downloads}
          </div>
        )}
      </aside>
    </div>
  );

  const studio = (
    <div
      className={cn("relative h-full min-h-0 bg-[#0e1014] text-zinc-100 [color-scheme:dark]", dragOver && "ring-2 ring-inset ring-primary")}
      data-testid="image-studio"
      data-kind={cfg.kind}
      lang={locale === "kh" ? "km" : undefined}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        addFiles([...e.dataTransfer.files]);
      }}
    >
      {body}
      {hiddenPicker}
    </div>
  );

  return (
    <WorkspaceShell
      slug={slug}
      title={tool.name}
      backHref={ROUTES.PUBLIC.CATALOG(tool.catalogSlug)}
      toolbar={<ToolbarControls {...props} shape={{ ...shape, optionFields: [] }} />}
      input={null}
      output={null}
      inputLabel={t("studio.files")}
      outputLabel={t("studio.output")}
      status={statusBar}
      mobilePane={mobilePane}
      onMobilePane={setMobilePane}
      single={studio}
      previewMode={previewMode}
    />
  );
}

function ZoomBtn({
  children,
  label,
  onClick,
  active,
  testId,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  testId?: string;
}) {
  return (
    <AppButton
      bare
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-md hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 md:h-8 md:w-8",
        active && "bg-white/15",
      )}
    >
      {children}
    </AppButton>
  );
}

function Readout({
  origBytes,
  origDims,
  resBytes,
  resDims,
  delta,
  summary,
  name,
  running,
  error,
  collage,
  count,
  ico,
}: {
  origBytes: number;
  origDims: { w: number; h: number } | null;
  resBytes: number | null;
  resDims: { w: number; h: number } | null;
  delta: number | null;
  summary?: string;
  name?: string;
  running: boolean;
  error: string | null;
  collage: boolean;
  count: number;
  ico: boolean;
}) {
  const { t } = useOptionalI18n();
  const pct = delta === null ? null : Math.round(Math.abs(delta) * 100);
  return (
    <div className="text-xs" data-testid="studio-readout" aria-live="polite">
      <div className="flex items-baseline justify-between gap-2 text-zinc-400">
        <span>{collage ? t("imageStudio.nImages", { count }) : t("imageStudio.original")}</span>
        <span className="tabular-nums text-zinc-200" data-testid="readout-original">
          {formatBytes(origBytes)}
          {origDims ? ` · ${origDims.w}×${origDims.h}` : ""}
        </span>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-2 text-zinc-400">
        <span>{t("imageStudio.result")}</span>
        <span className={cn("tabular-nums", running ? "text-zinc-400" : "text-zinc-100")} data-testid="readout-result">
          {resBytes !== null ? formatBytes(resBytes) : "—"}
          {resDims && !ico ? ` · ${resDims.w}×${resDims.h}` : ""}
          {pct !== null && (
            <span
              className={cn(
                "ml-1.5 rounded px-1 py-0.5 text-[10px] font-semibold",
                delta! < -0.005
                  ? "bg-emerald-500/20 text-emerald-300"
                  : delta! > 0.005
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-white/10 text-zinc-300",
              )}
              data-testid="readout-delta"
            >
              {delta! < -0.005
                ? t("imageStudio.smaller", { pct })
                : delta! > 0.005
                  ? t("imageStudio.larger", { pct })
                  : t("imageStudio.sameSize")}
            </span>
          )}
        </span>
      </div>
      {summary && (
        <p className="mt-1 text-[11px] leading-snug text-zinc-400" data-testid="readout-summary">
          {summary}
        </p>
      )}
      {name && (
        <p className="mt-0.5 truncate text-[11px] text-zinc-400" title={name}>
          {name}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-[11px] text-red-400" data-testid="readout-error">
          {error}
        </p>
      )}
    </div>
  );
}

function EmptyStage({
  rules,
  maxFiles,
  previewMode,
  tool,
  onFiles,
  onBrowse,
  problem,
  files,
  setFiles,
  min,
}: {
  rules: { accept: string[]; label: string };
  maxFiles: number;
  previewMode: boolean;
  tool: { catalogSlug: string; slug: string; name: string };
  onFiles: (f: File[]) => void;
  onBrowse: () => void;
  problem: string | null;
  files: File[];
  setFiles: (f: File[]) => void;
  min: number;
}) {
  const { t } = useOptionalI18n();
  void onFiles;
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-4" data-testid="studio-empty">
      {previewMode ? (
        <div className="w-full max-w-md rounded-xl bg-background p-4 text-foreground">
          <FileDropzone
            label={rules.label}
            accept={rules.accept}
            max={maxFiles}
            files={files}
            onChange={setFiles}
            maxFileMb={MAX_FILE_MB}
            testPicker={{ catalogSlug: tool.catalogSlug, toolSlug: tool.slug, toolName: tool.name }}
          />
        </div>
      ) : (
        <AppButton
          bare
          type="button"
          onClick={onBrowse}
          data-testid="studio-dropzone"
          className="group flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-white/20 bg-white/[0.03] px-6 py-10 text-center transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 motion-reduce:transition-none"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/20 text-primary">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="text-base font-semibold text-zinc-100">
            {maxFiles > 1 ? t("imageStudio.dropMany") : t("imageStudio.dropOne")}
          </span>
          <span className="text-xs leading-relaxed text-zinc-400">
            {t("imageStudio.formats", { accept: rules.accept.map((a) => a.replace(".", "").toUpperCase()).join(", ") })}
            {maxFiles > 1 && <> · {t("imageStudio.upTo", { max: maxFiles })}</>}
            {min > 1 && <> · {t("imageStudio.atLeast", { min })}</>}
          </span>
          <span className="text-[11px] text-zinc-400">{t("imageStudio.pasteHint")}</span>
        </AppButton>
      )}
      {problem && (
        <p
          role="alert"
          className="absolute inset-x-4 top-4 rounded-lg border border-amber-500/40 bg-amber-950/80 px-3 py-2 text-xs text-amber-100"
        >
          {problem}
        </p>
      )}
    </div>
  );
}
