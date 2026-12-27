"use client";

/** Image resize assist component (tools area). */
import { AppImage } from "@/components/custom/app-image";
import { Lock, RotateCcw, Unlock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppButton } from "@/components/custom";
import type { OptionValues } from "@/components/tools/options-form";
import { computeResizeTarget } from "@/tools/client/image/transform";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

interface Props {
  files: File[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
}

function useStrictObjectUrl(file: File | undefined) {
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

const PRESET_SCALES = [25, 50, 75, 100] as const;

/** Interactive drag-to-resize visual preview for resize-image (corner/edge drag handles, presets, and aspect lock). */
export function ImageResizeAssist({ files, values, onChange, disabled }: Props) {
  const { t } = useOptionalI18n();
  const [activeIdx, setActiveIdx] = useState(0);
  const idx = activeIdx < files.length ? activeIdx : 0;
  const file = files[idx];
  const url = useStrictObjectUrl(file);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    dir: "se" | "e" | "s";
    sx: number;
    sy: number;
    startW: number;
    startH: number;
  } | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setNat(null);
  }, [file]);

  const natW = nat?.w ?? 800;
  const natH = nat?.h ?? 600;
  const mode = String(values.mode ?? "pixels");
  const keepAspect = values.keep_aspect === undefined ? true : Boolean(values.keep_aspect);
  const noUpscale = Boolean(values.no_upscale);

  const effectiveOpts: Record<string, unknown> = {
    ...values,
    mode,
    keep_aspect: keepAspect,
    no_upscale: noUpscale,
    width: values.width === undefined && values.height === undefined && mode !== "percent" ? 1024 : values.width,
    percent: values.percent === undefined ? 50 : values.percent,
  };
  const [targetW, targetH] = computeResizeTarget(natW, natH, effectiveOpts);
  const scalePct = Math.round((targetW / Math.max(1, natW)) * 100);

  const applyScalePreset = (pct: number) => {
    if (mode === "percent") {
      onChange({ ...values, percent: pct });
      return;
    }
    const nextW = Math.max(1, Math.round((natW * pct) / 100));
    const nextH = Math.max(1, Math.round((natH * pct) / 100));
    onChange({ ...values, width: nextW, height: nextH });
  };

  const begin = (dir: "se" | "e" | "s") => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore in environments without pointer capture
    }
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    dragRef.current = { dir, sx: e.clientX, sy: e.clientY, startW: targetW, startH: targetH };
    setDragging(true);
  };

  const move = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const rect = boxRef.current?.getBoundingClientRect();
    if (!d || !rect || !rect.width || !rect.height) return;

    const dPxX = ((e.clientX - d.sx) / rect.width) * natW;
    const dPxY = ((e.clientY - d.sy) / rect.height) * natH;

    if (mode === "percent") {
      const ratio = d.dir === "s" ? (d.startH + dPxY) / natH : (d.startW + dPxX) / natW;
      const maxPct = noUpscale ? 100 : 1000;
      const pct = Math.max(1, Math.min(maxPct, Math.round(ratio * 100)));
      onChange({ ...values, percent: pct });
      return;
    }

    const maxW = noUpscale ? natW : 20000;
    const maxH = noUpscale ? natH : 20000;
    let nextW = d.startW;
    let nextH = d.startH;

    if (keepAspect) {
      let s = 1;
      if (d.dir === "e") {
        s = Math.max(1 / natW, (d.startW + dPxX) / natW);
      } else if (d.dir === "s") {
        s = Math.max(1 / natH, (d.startH + dPxY) / natH);
      } else {
        s = Math.max(1 / natW, 1 / natH, Math.max((d.startW + dPxX) / natW, (d.startH + dPxY) / natH));
      }
      if (noUpscale) s = Math.min(1, s);
      nextW = Math.max(1, Math.min(maxW, Math.round(natW * s)));
      nextH = Math.max(1, Math.min(maxH, Math.round(natH * s)));
    } else {
      if (d.dir === "e" || d.dir === "se") {
        nextW = Math.max(1, Math.min(maxW, Math.round(d.startW + dPxX)));
      }
      if (d.dir === "s" || d.dir === "se") {
        nextH = Math.max(1, Math.min(maxH, Math.round(d.startH + dPxY)));
      }
    }

    onChange({ ...values, width: nextW, height: nextH });
  };

  const up = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const boxWpct = Math.max(6, Math.min(100, (targetW / Math.max(1, natW)) * 100));
  const boxHpct = Math.max(6, Math.min(100, (targetH / Math.max(1, natH)) * 100));
  const hasCustomValues = values.width !== undefined || values.height !== undefined || values.percent !== undefined;

  return (
    <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="resize-assist">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/30 p-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {files.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" data-testid="resize-file-switcher">
              {files.map((f, i) => (
                <AppButton
                  key={`${f.name}-${i}`}
                  type="button"
                  size="sm"
                  variant={i === idx ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => setActiveIdx(i)}
                  data-testid={`resize-file-pill-${i}`}
                  className="h-[var(--control-sm)] max-w-[11rem] truncate px-2.5 text-xs"
                >
                  {f.name}
                </AppButton>
              ))}
            </div>
          )}
          <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground" data-testid="resize-dims">
            {nat ? `${nat.w} × ${nat.h} → ${targetW} × ${targetH} px (${scalePct}%)` : `${targetW} × ${targetH} px (${scalePct}%)`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mode !== "percent" && (
            <AppButton
              type="button"
              size="sm"
              variant={keepAspect ? "default" : "outline"}
              disabled={disabled}
              onClick={() => onChange({ ...values, keep_aspect: !keepAspect })}
              leftIcon={keepAspect ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              data-testid="resize-lock-aspect"
              className="h-[var(--control-sm)] px-2.5 text-xs"
            >
              {keepAspect ? t("toolAssist.ratioLocked") : t("toolAssist.freeRatio")}
            </AppButton>
          )}
          {PRESET_SCALES.map((pct) => (
            <AppButton
              key={pct}
              type="button"
              size="sm"
              variant={scalePct === pct && (mode === "percent" || targetH === Math.round((natH * pct) / 100)) ? "default" : "outline"}
              disabled={disabled}
              onClick={() => applyScalePreset(pct)}
              data-testid={`resize-preset-${pct}`}
              className="h-[var(--control-sm)] px-2 text-xs tabular-nums"
            >
              {pct}%
            </AppButton>
          ))}
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !hasCustomValues}
            onClick={() => onChange({ ...values, width: undefined, height: undefined, percent: undefined })}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            data-testid="resize-reset"
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            {t("toolUi.reset")}
          </AppButton>
        </div>
      </div>

      <div className="mx-auto w-full max-w-lg overflow-hidden rounded-xl border border-border/70 bg-muted/40 p-2">
        <div
          ref={boxRef}
          data-testid="resize-stage"
          className="relative mx-auto w-full select-none overflow-hidden rounded-lg bg-black/70"
          style={nat ? { aspectRatio: `${nat.w} / ${nat.h}` } : undefined}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {url && (
            <AppImage
              local
              src={url}
              alt={t("toolUi.resizeImageAlt")}
              draggable={false}
              className="pointer-events-none block w-full opacity-30"
              onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            />
          )}

          <div
            data-testid="resize-box"
            className={cn(
              "absolute left-0 top-0 border-2 border-dashed border-primary transition-colors",
              dragging ? "bg-primary/10" : "bg-transparent",
            )}
            style={{ width: `${boxWpct}%`, height: `${boxHpct}%` }}
          >
            {url && (
              <AppImage
                local
                src={url}
                alt={t("toolUi.resizedPreview")}
                draggable={false}
                className="pointer-events-none block h-full w-full object-fill"
              />
            )}

            <span
              data-testid="resize-handle-e"
              title={t("toolUi.dragWidth")}
              onPointerDown={begin("e")}
              className="absolute -right-2 top-1/2 h-5 w-3 -translate-y-1/2 cursor-ew-resize touch-none rounded-full border-2 border-white bg-primary shadow"
            />
            <span
              data-testid="resize-handle-s"
              title={t("toolUi.dragHeight")}
              onPointerDown={begin("s")}
              className="absolute -bottom-2 left-1/2 h-3 w-5 -translate-x-1/2 cursor-ns-resize touch-none rounded-full border-2 border-white bg-primary shadow"
            />
            <span
              data-testid="resize-handle-se"
              title={t("toolUi.dragCorner")}
              onPointerDown={begin("se")}
              className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-primary shadow"
            />
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-muted-foreground">{t("toolAssist.resizeHint")}</p>
    </div>
  );
}
