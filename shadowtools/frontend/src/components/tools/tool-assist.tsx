"use client";

/* Visual helpers shown above a tool's option form: they read the picked file and fill the matching options.
 *  - trim tools: play the file and set start / end from the playhead
 *  - crop-image: drag a crop box on the picture */
import { AppImage } from "@/components/custom/app-image";
import { Clock, Eye, Flag, FlagTriangleRight, Loader2, Regex, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppButton, AppCombobox, AppSimpleTable, AppToggleButton, type ComboboxOption } from "@/components/custom";
import { AudioWaveAssist } from "@/components/tools/audio-wave";
import { PreviewModal } from "@/components/tools/preview-modal";
import { ImageResizeAssist } from "@/components/tools/image-resize-assist";
import { ImageWatermarkAssist } from "@/components/tools/image-watermark-assist";
import type { OptionValues } from "@/components/tools/options-form";
import { decodeImageEx } from "@/tools/client/image/common";
import { applyExifOrientation, applyImageEditorPipeline, scalePreviewRgba } from "@/tools/client/image/editor";
import { exifOrientation } from "@/tools/client/shared/exif";
import type { RgbaImage } from "@/tools/client/shared/img-canvas";
import { AUDIO_TOOL_SLUGS } from "@/lib/audio-tools";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

interface Props {
  slug: string;
  files: File[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
  /** Option names the tool has (lets a helper know which fields it can fill). */
  fieldNames?: string[];
}

/** Video tools that pick a part of the video in a window (the audio tools draw their own wave, see audio-wave.tsx). */
const TRIM: Record<string, { kind: "video"; end: "end" | "duration" }> = {
  "video-trimmer-cutter": { kind: "video", end: "end" },
  "video-to-gif-converter": { kind: "video", end: "duration" },
};

const CSV_TOOLS = new Set(["filter-csv-rows", "sort-csv-rows", "deduplicate-csv-rows", "split-csv-file"]);

/** True when a tool has an assist panel. */
export const hasToolAssist = (slug: string) =>
  slug in TRIM ||
  AUDIO_TOOL_SLUGS.has(slug) ||
  slug === "crop-image" ||
  slug === "resize-image" ||
  slug === "image-editor" ||
  slug === "watermark-image" ||
  slug === "cron-expression-parser" ||
  slug === "regex-tester" ||
  CSV_TOOLS.has(slug);

/** 75.4 -> "1:15", 3725 -> "1:02:05" */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
/** "1:15" | "75" | "0:01:15" -> seconds (NaN when not a time) */
export function parseClock(v: unknown): number {
  const t = String(v ?? "").trim();
  if (!t) return NaN;
  const parts = t.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return NaN;
  return parts.reduce((a, n) => a * 60 + n, 0);
}

function useObjectUrl(file: File | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
    };
  }, [file]);
  return url;
}

function TrimPlayer({
  slug,
  file,
  values,
  onChange,
  disabled,
}: {
  slug: string;
  file: File;
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
}) {
  const { t } = useOptionalI18n();
  const cfg = TRIM[slug];
  const endLabel = cfg.end === "end" ? t("toolAssist.endHere") : t("toolAssist.lengthHere");
  const url = useObjectUrl(file);
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [dur, setDur] = useState(0);
  const [now, setNow] = useState(0);
  const start = parseClock(values.start ?? "0:00");
  const startS = Number.isFinite(start) ? start : 0;
  const endRaw = cfg.end === "end" ? parseClock(values.end) : startS + Number(values[cfg.end] ?? 0);
  const endS = Number.isFinite(endRaw) && endRaw > startS ? endRaw : dur;
  const pct = (x: number) => (dur ? Math.min(100, Math.max(0, (x / dur) * 100)) : 0);

  const setStart = () => onChange({ ...values, start: formatClock(now) });
  const setEnd = () => {
    if (now <= startS) return;
    onChange({ ...values, [cfg.end]: cfg.end === "end" ? formatClock(now) : Math.round((now - startS) * 10) / 10 });
  };
  const seekTrack = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (ref.current && dur) ref.current.currentTime = ((e.clientX - r.left) / r.width) * dur;
  };
  const common = {
    ref,
    src: url ?? undefined,
    controls: true,
    preload: "metadata",
    onLoadedMetadata: () => setDur(ref.current?.duration || 0),
    onTimeUpdate: () => setNow(ref.current?.currentTime || 0),
    className: "w-full rounded-xl bg-black",
  } as const;

  return (
    <div className="space-y-3" data-testid="trim-assist">
      <video {...common} className="max-h-64 w-full rounded-xl bg-black" />
      <div role="presentation" onClick={seekTrack} className="relative h-3 cursor-pointer rounded-full bg-muted" data-testid="trim-track">
        {dur > 0 && (
          <div
            className="absolute inset-y-0 rounded-full bg-primary/60"
            style={{ left: `${pct(startS)}%`, width: `${Math.max(0.5, pct(endS) - pct(startS))}%` }}
          />
        )}
        {dur > 0 && <div className="absolute -top-1 h-5 w-0.5 bg-foreground" style={{ left: `${pct(now)}%` }} />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {dur === 0 ? (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t("toolAssist.readingFile")}
          </span>
        ) : (
          <>
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={setStart}
              leftIcon={<Flag className="h-4 w-4" />}
              data-testid="trim-set-start"
            >
              {t("toolUi.startHere")}
            </AppButton>
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || now <= startS}
              onClick={setEnd}
              leftIcon={<FlagTriangleRight className="h-4 w-4" />}
              data-testid="trim-set-end"
            >
              {endLabel}
            </AppButton>
            <span className={cn("ml-auto tabular-nums text-muted-foreground")}>
              {t("toolAssist.trimNow", {
                now: formatClock(now),
                start: formatClock(startS),
                end: formatClock(endS),
                total: formatClock(dur),
              })}
            </span>
          </>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">{t("toolAssist.trimHelp", { start: t("toolUi.startHere"), end: endLabel })}</p>
    </div>
  );
}

/** One quiet line under the file: the chosen part, and a button that opens the player in a window (nothing loads until then). */
function TrimAssist({
  slug,
  file,
  values,
  onChange,
  disabled,
}: {
  slug: string;
  file: File;
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
}) {
  const { t } = useOptionalI18n();
  const cfg = TRIM[slug];
  const [open, setOpen] = useState(false);
  const start = parseClock(values.start ?? "0:00");
  const end = cfg.end === "end" ? parseClock(values.end) : (Number.isFinite(start) ? start : 0) + Number(values[cfg.end] ?? 0);
  const label =
    Number.isFinite(end) && end > 0
      ? `${formatClock(Number.isFinite(start) ? start : 0)} – ${formatClock(end)}`
      : t("toolAssist.trimFrom", { start: formatClock(Number.isFinite(start) ? start : 0) });
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2"
      data-testid="trim-assist-bar"
    >
      <p className="text-xs text-muted-foreground">
        {t("toolAssist.partToKeep")} <span className="font-medium tabular-nums text-foreground">{label}</span>
      </p>
      <AppButton
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled}
        leftIcon={<Eye className="h-3.5 w-3.5" />}
        onClick={() => setOpen(true)}
        data-testid="trim-open"
      >
        {t("toolAssist.pickOnVideo")}
      </AppButton>
      <PreviewModal
        open={open}
        onOpenChange={setOpen}
        title={file.name}
        subtitle={t("toolUi.trimSubtitle")}
        allowFullscreenToggle={false}
        className="sm:h-auto sm:max-w-3xl"
        bodyClassName="p-4"
      >
        {open && <TrimPlayer slug={slug} file={file} values={values} onChange={onChange} disabled={disabled} />}
      </PreviewModal>
    </div>
  );
}

function CropAssist({
  file,
  values,
  onChange,
  disabled,
}: {
  file: File;
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
}) {
  const { t } = useOptionalI18n();
  const url = useObjectUrl(file);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    mode: "move" | "tl" | "tr" | "bl" | "br";
    sx: number;
    sy: number;
    r: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const pixels = String(values.unit ?? "percent") === "pixels";
  const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) && v !== "" && v !== undefined ? Number(v) : d);

  // the crop as percent of the picture, whatever unit the options use
  const r = (() => {
    const x = num(values.x, 10),
      y = num(values.y, 10),
      w = num(values.width, 80),
      h = num(values.height, 80);
    if (!pixels) return { x, y, w, h };
    if (!nat) return { x: 10, y: 10, w: 80, h: 80 };
    return { x: (x / nat.w) * 100, y: (y / nat.h) * 100, w: (w / nat.w) * 100, h: (h / nat.h) * 100 };
  })();

  const write = (n: { x: number; y: number; w: number; h: number }) => {
    const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const w = c(n.w, 2, 100),
      h = c(n.h, 2, 100);
    const x = c(n.x, 0, 100 - w),
      y = c(n.y, 0, 100 - h);
    if (pixels && nat)
      onChange({
        ...values,
        x: Math.round((x / 100) * nat.w),
        y: Math.round((y / 100) * nat.h),
        width: Math.round((w / 100) * nat.w),
        height: Math.round((h / 100) * nat.h),
      });
    else {
      const rw = Math.max(2, Math.min(100, Math.round(w)));
      const rh = Math.max(2, Math.min(100, Math.round(h)));
      const rx = Math.max(0, Math.min(100 - rw, Math.round(x)));
      const ry = Math.max(0, Math.min(100 - rh, Math.round(y)));
      onChange({ ...values, x: rx, y: ry, width: rw, height: rh });
    }
  };
  const down = (mode: "move" | "tl" | "tr" | "bl" | "br") => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    drag.current = { mode, sx: e.clientX, sy: e.clientY, r };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current,
      b = box.current?.getBoundingClientRect();
    if (!d || !b) return;
    const dx = ((e.clientX - d.sx) / b.width) * 100,
      dy = ((e.clientY - d.sy) / b.height) * 100;
    const o = d.r;
    if (d.mode === "move") write({ ...o, x: o.x + dx, y: o.y + dy });
    else {
      const left = d.mode.includes("l"),
        top = d.mode.includes("t");
      const nx = left ? Math.min(o.x + dx, o.x + o.w - 2) : o.x,
        ny = top ? Math.min(o.y + dy, o.y + o.h - 2) : o.y;
      write({ x: nx, y: ny, w: left ? o.w - (nx - o.x) : Math.max(2, o.w + dx), h: top ? o.h - (ny - o.y) : Math.max(2, o.h + dy) });
    }
  };
  const up = () => {
    drag.current = null;
  };
  const handle = "absolute h-4 w-4 rounded-full border-2 border-white bg-primary shadow touch-none";

  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="crop-assist">
      <div
        ref={box}
        className="relative mx-auto w-full max-w-lg select-none overflow-hidden rounded-xl bg-black/80"
        style={nat ? { aspectRatio: `${nat.w} / ${nat.h}` } : undefined}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {url && (
          <AppImage
            local
            src={url}
            alt={t("toolUi.cropAlt")}
            className="block w-full"
            draggable={false}
            onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          />
        )}
        {nat && (
          <div
            data-testid="crop-box"
            onPointerDown={down("move")}
            className="absolute cursor-move touch-none border-2 border-dashed border-white"
            style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%`, boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)" }}
          >
            <span onPointerDown={down("tl")} className={cn(handle, "-left-2 -top-2 cursor-nwse-resize")} />
            <span onPointerDown={down("tr")} className={cn(handle, "-right-2 -top-2 cursor-nesw-resize")} />
            <span onPointerDown={down("bl")} className={cn(handle, "-bottom-2 -left-2 cursor-nesw-resize")} />
            <span onPointerDown={down("br")} className={cn(handle, "-bottom-2 -right-2 cursor-nwse-resize")} />
          </div>
        )}
      </div>
      <p className="text-center text-[11px] text-muted-foreground">
        {nat ? `${t("toolAssist.cropSize", { w: Math.round((r.w / 100) * nat.w), h: Math.round((r.h / 100) * nat.h) })} ` : ""}
        {t("toolAssist.cropHelp")}
      </p>
    </div>
  );
}

const nz = (v: unknown, d: number) => (v === undefined || v === "" || !Number.isFinite(Number(v)) ? d : Number(v));

/** Real-time canvas live preview for Image Editor & Filters (matches the full export pipeline). */
function EditorAssist({
  files,
  values,
  onChange,
  disabled,
}: {
  files: File[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
}) {
  const { t } = useOptionalI18n();
  const [activeIdx, setActiveIdx] = useState(0);
  const idx = activeIdx < files.length ? activeIdx : 0;
  const file = files[idx];
  const url = useObjectUrl(file);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderedOnceRef = useRef(false);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [previewBase, setPreviewBase] = useState<{
    image: RgbaImage;
    scale: number;
    natW: number;
    natH: number;
  } | null>(null);
  const [outDims, setOutDims] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    renderedOnceRef.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setPreviewBase(null);
    setOutDims(null);
    setCanvasReady(false);

    (async () => {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (cancelled) return;
        const orient = exifOrientation(bytes);
        const dec = await decodeImageEx(bytes, file.name);
        if (cancelled) return;
        const oriented = orient > 1 ? applyExifOrientation(dec.frames[0], orient) : dec.frames[0];
        const { image, scale } = scalePreviewRgba(oriented, 560);
        if (!cancelled) {
          setPreviewBase({ image, scale, natW: oriented.width, natH: oriented.height });
        }
      } catch {
        // Keep the <img> fallback active if decode is unavailable
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [file]);

  useEffect(() => {
    if (!previewBase) return;
    let cancelled = false;
    const delay = renderedOnceRef.current ? 45 : 0;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const out = compareOriginal ? previewBase.image : applyImageEditorPipeline(previewBase.image, values, previewBase.scale);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        canvas.width = out.width;
        canvas.height = out.height;
        const imgData =
          typeof ImageData !== "undefined"
            ? new ImageData(new Uint8ClampedArray(out.rgba), out.width, out.height)
            : ctx.createImageData(out.width, out.height);
        if (typeof ImageData === "undefined") {
          imgData.data.set(out.rgba);
        }
        ctx.putImageData(imgData, 0, 0);
        if (!cancelled) {
          renderedOnceRef.current = true;
          setCanvasReady(true);
        }
      }
      if (!cancelled) {
        const rotDeg = String(values.rotate ?? "0");
        const swapped = rotDeg === "90" || rotDeg === "270";
        const baseW = swapped ? previewBase.natH : previewBase.natW;
        const baseH = swapped ? previewBase.natW : previewBase.natH;
        const bw = Math.max(0, Math.min(500, Math.round(nz(values.border_width, 0))));
        const sAngle = Math.max(-45, Math.min(45, nz(values.straighten, 0)));
        if (sAngle !== 0) {
          const rad = (Math.abs(sAngle) * Math.PI) / 180;
          setOutDims({
            w: Math.round(baseW * Math.cos(rad) + baseH * Math.sin(rad)) + bw * 2,
            h: Math.round(baseW * Math.sin(rad) + baseH * Math.cos(rad)) + bw * 2,
          });
        } else {
          setOutDims({ w: baseW + bw * 2, h: baseH + bw * 2 });
        }
      }
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [previewBase, values, compareOriginal]);

  const resetEdits = () => {
    setCompareOriginal(false);
    onChange({
      rotate: "0",
      flip: "none",
      filter: "none",
      format: "keep",
      border_color: "#ffffff",
    });
  };

  // Fallback CSS approximation while decoding or when canvas 2d context is unavailable
  const rot = compareOriginal ? 0 : nz(values.rotate, 0) + nz(values.straighten, 0);
  const flip = compareOriginal ? "none" : String(values.flip ?? "none");
  const sx = flip === "horizontal" || flip === "both" ? -1 : 1,
    sy = flip === "vertical" || flip === "both" ? -1 : 1;
  const preset = compareOriginal ? "none" : String(values.filter ?? "none");
  const presetCss =
    preset === "grayscale" || preset === "bw"
      ? "grayscale(1)" + (preset === "bw" ? " contrast(2)" : "")
      : preset === "sepia" || preset === "vintage"
        ? "sepia(1)"
        : preset === "invert"
          ? "invert(1)"
          : preset === "duotone"
            ? "grayscale(1) sepia(1) hue-rotate(190deg)"
            : "";
  const css = compareOriginal
    ? undefined
    : [
        `brightness(${Math.max(0, 1 + nz(values.brightness, 0) / 100)})`,
        `contrast(${Math.max(0, 1 + nz(values.contrast, 0) / 100)})`,
        `saturate(${Math.max(0, 1 + nz(values.saturation, 0) / 100)})`,
        `hue-rotate(${nz(values.hue, 0)}deg)`,
        nz(values.blur, 0) > 0 ? `blur(${nz(values.blur, 0) / 4}px)` : "",
        presetCss,
      ]
        .filter(Boolean)
        .join(" ");
  const vig = compareOriginal ? 0 : nz(values.vignette, 0);
  const bw = compareOriginal ? 0 : nz(values.border_width, 0);
  const cr = compareOriginal ? 0 : nz(values.corner_radius, 0);

  return (
    <div className="space-y-2.5 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="editor-assist">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {files.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" data-testid="editor-file-switcher">
              {files.map((f, i) => (
                <AppButton
                  key={`${f.name}-${i}`}
                  type="button"
                  size="sm"
                  variant={i === idx ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => setActiveIdx(i)}
                  data-testid={`editor-file-pill-${i}`}
                  className="h-[var(--control-sm)] max-w-[11rem] truncate px-2.5 text-xs"
                >
                  {f.name}
                </AppButton>
              ))}
            </div>
          )}
          <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground" data-testid="editor-dims">
            {previewBase
              ? outDims && (outDims.w !== previewBase.natW || outDims.h !== previewBase.natH) && !compareOriginal
                ? `${previewBase.natW} × ${previewBase.natH} → ${outDims.w} × ${outDims.h} px`
                : `${previewBase.natW} × ${previewBase.natH} px`
              : file?.name}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <AppButton
            type="button"
            size="sm"
            variant={compareOriginal ? "default" : "outline"}
            disabled={disabled}
            onClick={() => setCompareOriginal((v) => !v)}
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            data-testid="editor-compare-toggle"
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            {compareOriginal ? t("toolAssist.showingOriginal") : t("toolAssist.compareOriginal")}
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={resetEdits}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            data-testid="editor-reset-btn"
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            {t("toolUi.resetEdits")}
          </AppButton>
        </div>
      </div>

      <div className="mx-auto flex max-h-72 w-full max-w-lg items-center justify-center overflow-hidden rounded-xl bg-black/70 p-2">
        <canvas
          ref={canvasRef}
          data-testid="editor-preview-canvas"
          className={cn("block max-h-64 max-w-full rounded-sm object-contain", !canvasReady && "hidden")}
        />
        {!canvasReady && url && (
          <div
            className="relative inline-block max-w-full"
            style={{
              outline: bw ? `${Math.min(24, Math.max(1, bw / 4))}px solid ${String(values.border_color ?? "#ffffff")}` : undefined,
              borderRadius: cr > 0 ? `${Math.min(48, cr)}px` : undefined,
              overflow: cr > 0 ? "hidden" : undefined,
              transform: `rotate(${rot}deg) scale(${sx}, ${sy})`,
              transition: "transform .2s",
            }}
          >
            <AppImage
              local
              src={url}
              alt={t("toolUi.preview")}
              draggable={false}
              className="block max-h-64 max-w-full"
              style={css ? { filter: css } : undefined}
            />
            {vig > 0 && (
              <span
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(ellipse at center, transparent ${Math.max(20, 80 - vig * 0.5)}%, rgba(0,0,0,${Math.min(0.9, vig / 100)}) 100%)`,
                }}
              />
            )}
          </div>
        )}
      </div>
      <p className="text-center text-[11px] text-muted-foreground">
        {compareOriginal ? t("toolAssist.originalHint") : t("toolAssist.liveHint")}
      </p>
    </div>
  );
}

const DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };

/** Small CSV reader for the preview (quotes, doubled quotes, CRLF). Only the first rows are read. */
export function parseCsvPreview(text: string, delimiter: string, maxRows = 6): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    q = false;
  for (let i = 0; i < text.length && rows.length < maxRows; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
      continue;
    }
    if (c === '"') q = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (rows.length < maxRows && (cell || row.length)) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}
/** Guesses the CSV delimiter from the first lines. */
export function detectDelimiter(text: string): string {
  const line = text.split(/\r?\n/, 1)[0] ?? "";
  const best = [",", ";", "\t", "|"].map((d) => [d, line.split(d).length] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 1 ? best[0] : ",";
}

/** First rows of the CSV with clickable column names that fill the tool's column option(s). */
function CsvAssist({
  file,
  values,
  onChange,
  disabled,
  fieldNames = [],
}: {
  file: File;
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
  fieldNames?: string[];
}) {
  const { t } = useOptionalI18n();
  const [rows, setRows] = useState<string[][] | null>(null);
  const targets = ["column", "column2", "columns"].filter((n) => fieldNames.includes(n));
  const [target, setTarget] = useState(targets[0] ?? "column");
  const hasHeader = values.header !== false;
  const delimOpt = String(values.delimiter ?? "auto");
  useEffect(() => {
    let off = false;
    file
      .slice(0, 65536)
      .text()
      .then((t) => {
        if (off) return;
        const d = DELIMS[delimOpt] ?? detectDelimiter(t);
        setRows(parseCsvPreview(t, d, 6));
      })
      .catch(() => !off && setRows([]));
    return () => {
      off = true;
    };
  }, [file, delimOpt]);
  if (!rows) return null;
  if (!rows.length) return <p className="text-xs text-muted-foreground">{t("toolUi.fileEmpty")}</p>;
  const cols = Math.max(...rows.map((r) => r.length));
  const head = hasHeader ? rows[0] : Array.from({ length: cols }, (_, i) => String.fromCharCode(65 + (i % 26)));
  const body = (hasHeader ? rows.slice(1) : rows).slice(0, 5);
  const letter = (i: number) => String.fromCharCode(65 + (i % 26));
  const labelOf: Record<string, string> = {
    column: t("toolAssist.column"),
    column2: t("toolAssist.column2"),
    columns: t("toolAssist.columns"),
  };
  const pick = (i: number) => {
    const name = hasHeader && head[i] ? head[i] : letter(i);
    if (target === "columns") {
      const cur = String(values.columns ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      onChange({ ...values, columns: (cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name]).join(", ") });
    } else onChange({ ...values, [target]: name });
  };
  const chosen = (name: string) =>
    targets.some((t) =>
      String(values[t] ?? "")
        .split(",")
        .map((x) => x.trim())
        .includes(name),
    );
  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="csv-assist">
      {targets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">{t("toolAssist.clickColumn")}</span>
          {targets.map((tg) => (
            <AppButton
              key={tg}
              type="button"
              size="sm"
              variant={target === tg ? "default" : "outline"}
              disabled={disabled}
              onClick={() => setTarget(tg)}
              data-testid={`csv-target-${tg}`}
            >
              {labelOf[tg]}
            </AppButton>
          ))}
        </div>
      )}
      <AppSimpleTable
        className="rounded-xl border border-border/60 bg-background"
        compact
        striped
        rows={body}
        columns={Array.from({ length: cols }, (_, i) => {
          const name = hasHeader && head[i] ? head[i] : letter(i);
          return {
            key: String(i),
            header: (
              <AppToggleButton
                active={chosen(name)}
                disabled={disabled || targets.length === 0}
                data-testid={`csv-col-${i}`}
                onClick={() => pick(i)}
                className="rounded-md px-2 py-1 font-semibold transition"
                activeClassName="bg-primary text-primary-foreground"
                inactiveClassName="bg-muted hover:bg-primary/15"
              >
                {name}
              </AppToggleButton>
            ),
            headerClassName: "whitespace-nowrap border-b border-border/60 p-1.5",
            className: "max-w-[12rem] truncate whitespace-nowrap text-muted-foreground",
            render: (r: string[]) => r[i] ?? "",
          };
        })}
      />
      <p className="text-[11px] text-muted-foreground">
        {t("toolAssist.firstRows", { n: body.length })} {targets.length ? t("toolAssist.boxesUpdate") : ""}
      </p>
    </div>
  );
}

const CRON_PRESETS: ComboboxOption[] = [
  { label: "toolAssist.cron.everyMinute", value: "* * * * *", hint: "* * * * *" },
  { label: "toolAssist.cron.every5", value: "*/5 * * * *", hint: "*/5 * * * *" },
  { label: "toolAssist.cron.every15Work", value: "*/15 9-17 * * 1-5", hint: "*/15 9-17 * * 1-5" },
  { label: "toolAssist.cron.every30", value: "*/30 * * * *", hint: "*/30 * * * *" },
  { label: "toolAssist.cron.everyHour", value: "0 * * * *", hint: "0 * * * *" },
  { label: "toolAssist.cron.dailyMidnight", value: "0 0 * * *", hint: "0 0 * * *" },
  { label: "toolAssist.cron.daily9", value: "0 9 * * *", hint: "0 9 * * *" },
  { label: "toolAssist.cron.weekdays9", value: "0 9 * * 1-5", hint: "0 9 * * 1-5" },
  { label: "toolAssist.cron.weekly", value: "0 0 * * 0", hint: "0 0 * * 0" },
  { label: "toolAssist.cron.monthly", value: "0 0 1 * *", hint: "0 0 1 * *" },
  { label: "toolAssist.cron.every30s", value: "*/30 * * * * *", hint: "*/30 * * * * *" },
];

function CronAssist({ values, onChange, disabled }: { values: OptionValues; onChange: (v: OptionValues) => void; disabled?: boolean }) {
  const { t } = useOptionalI18n();
  const cur = String(values.input ?? "").trim();
  const matched = CRON_PRESETS.some((p) => p.value === cur) ? cur : "";
  const presets = CRON_PRESETS.map((p) => ({ ...p, label: t(p.label) }));
  return (
    <div className="space-y-1.5" data-testid="cron-assist">
      <label htmlFor="cron-preset-select" className="block text-xs font-medium text-foreground/80">
        {t("toolUi.commonPreset")}
      </label>
      <AppCombobox
        id="cron-preset-select"
        variant="field"
        clearable={false}
        options={presets}
        value={matched}
        onValueChange={(expr) => onChange({ ...values, input: expr })}
        placeholder={t("toolUi.choosePreset")}
        searchPlaceholder={t("toolAssist.searchSchedule")}
        emptyText={t("toolUi.noPreset")}
        disabled={disabled}
        leadingIcon={<Clock className="h-4 w-4" aria-hidden="true" />}
        triggerTestId="cron-preset-select"
        searchInputTestId="cron-preset-search"
        aria-label={t("toolUi.commonPreset")}
      />
    </div>
  );
}

const REGEX_PRESETS: Array<ComboboxOption & { sample: string }> = [
  {
    label: "toolAssist.regex.email",
    value: String.raw`(?P<user>[\w.+-]+)@(?P<domain>[\w-]+\.[A-Za-z]{2,})`,
    hint: "user@domain.com",
    sample: "contact: sok@shadow.com, dara@tools.org; invalid@local",
  },
  {
    label: "toolAssist.regex.url",
    value: String.raw`https?://[\w.-]+(?:/[\w./?%&=-]*)?`,
    hint: "https://…",
    sample: "Visit https://shadowtools.dev/admin?tab=1 or http://example.org/docs.",
  },
  {
    label: "toolAssist.regex.ipv4",
    value: String.raw`\b(?:\d{1,3}\.){3}\d{1,3}\b`,
    hint: "192.168.1.1",
    sample: "Server 192.168.1.10 connected to upstream 10.0.0.254 on port 8080.",
  },
  {
    label: "toolAssist.regex.isoDate",
    value: String.raw`(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})`,
    hint: "2026-12-17",
    sample: "Created on 2026-12-17; updated on 2027-01-05.",
  },
  {
    label: "toolAssist.regex.hex",
    value: String.raw`#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b`,
    hint: "#3b82f6",
    sample: "Primary: #3b82f6, accent: #10b981, short: #fff.",
  },
  {
    label: "toolAssist.regex.numbers",
    value: String.raw`-?\d+(?:\.\d+)?`,
    hint: "-42.5",
    sample: "Items: 12, discount: -3.50, total: 149.99 USD",
  },
  {
    label: "toolAssist.regex.phone",
    value: String.raw`\+?\d[\d\s()-]{6,}\d`,
    hint: "+855 12 345 678",
    sample: "Office: +855 12 345 678 or (555) 234-5678.",
  },
  {
    label: "toolAssist.regex.html",
    value: String.raw`<(?P<tag>[a-zA-Z][a-zA-Z0-9]*)\b[^>]*>`,
    hint: "<tag …>",
    sample: `<div class="card"><h1>Hello</h1><a href="/home">Link</a></div>`,
  },
  {
    label: "toolAssist.regex.handles",
    value: String.raw`@(?P<handle>[a-zA-Z0-9_]{2,})`,
    hint: "@username",
    sample: "Assigned to @menghor and @shadow_team for review.",
  },
  {
    label: "toolAssist.regex.dupWords",
    value: String.raw`\b(\w+)\s+\1\b`,
    hint: "word word",
    sample: "Check this this line for the the repeated words.",
  },
];

function RegexAssist({ values, onChange, disabled }: { values: OptionValues; onChange: (v: OptionValues) => void; disabled?: boolean }) {
  const { t } = useOptionalI18n();
  const cur = String(values.pattern ?? "");
  const matched = REGEX_PRESETS.some((p) => p.value === cur) ? cur : "";
  const presets = REGEX_PRESETS.map((p) => ({ ...p, label: t(p.label) }));
  return (
    <div className="space-y-1.5" data-testid="regex-assist">
      <label htmlFor="regex-preset-select" className="block text-xs font-medium text-foreground/80">
        {t("toolUi.commonRegexPreset")}
      </label>
      <AppCombobox
        id="regex-preset-select"
        variant="field"
        clearable={false}
        options={presets}
        value={matched}
        onValueChange={(pat) => {
          const preset = REGEX_PRESETS.find((p) => p.value === pat);
          const hasText = typeof values.input === "string" && values.input.trim().length > 0;
          onChange({
            ...values,
            pattern: pat,
            ...(preset && !hasText ? { input: preset.sample } : {}),
          });
        }}
        placeholder={t("toolUi.chooseRegexPreset")}
        searchPlaceholder={t("toolAssist.searchRegex")}
        emptyText={t("toolUi.noPreset")}
        disabled={disabled}
        leadingIcon={<Regex className="h-4 w-4" aria-hidden="true" />}
        triggerTestId="regex-preset-select"
        searchInputTestId="regex-preset-search"
        aria-label={t("toolUi.commonRegexPreset")}
      />
    </div>
  );
}

/** Per-tool helper panel (presets, previews, trim and crop helpers). */
export function ToolAssist({ slug, files, values, onChange, disabled, fieldNames }: Props) {
  if (slug === "cron-expression-parser") return <CronAssist values={values} onChange={onChange} disabled={disabled} />;
  if (slug === "regex-tester") return <RegexAssist values={values} onChange={onChange} disabled={disabled} />;
  const file = files[0];
  if (!file) return null;
  if (AUDIO_TOOL_SLUGS.has(slug))
    return <AudioWaveAssist slug={slug} files={files} values={values} onChange={onChange} disabled={disabled} />;
  if (slug in TRIM) return <TrimAssist slug={slug} file={file} values={values} onChange={onChange} disabled={disabled} />;
  if (CSV_TOOLS.has(slug)) return <CsvAssist file={file} values={values} onChange={onChange} disabled={disabled} fieldNames={fieldNames} />;
  if (slug === "image-editor") return <EditorAssist files={files} values={values} onChange={onChange} disabled={disabled} />;
  if (slug === "watermark-image") return <ImageWatermarkAssist files={files} values={values} onChange={onChange} disabled={disabled} />;
  if (slug === "resize-image") return <ImageResizeAssist files={files} values={values} onChange={onChange} disabled={disabled} />;
  if (slug === "crop-image") return <CropAssist file={file} values={values} onChange={onChange} disabled={disabled} />;
  return null;
}
