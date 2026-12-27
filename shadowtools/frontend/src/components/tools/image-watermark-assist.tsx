"use client";

/** Image watermark assist component (tools area). */
import { AppImage } from "@/components/custom/app-image";
import { File as FileIcon, Files, Grid3X3, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppButton } from "@/components/custom";
import type { OptionValues } from "@/components/tools/options-form";
import { OverlaySvg, measureText } from "@/components/tools/pdf/overlay-svg";
import { cn } from "@/lib/utils";
import {
  DEFAULT_WATERMARK_STYLE,
  layoutWatermark,
  watermarkStyleById,
  type OverlayOp,
  type WatermarkFont,
} from "@/tools/pdf/watermark-styles";
import { useOptionalI18n } from "@/context/i18n-provider";

interface Props {
  files: File[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
}

const num = (v: unknown, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d;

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

function boxOf(ops: OverlayOp[], pageW: number, pageH: number) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const op of ops) {
    const w = op.type === "rect" ? op.w : measureText(op.text, op.font, op.size, true);
    const h = op.type === "rect" ? op.h : op.size * 0.8;
    const r = (op.rot * Math.PI) / 180;
    for (const [lx, ly] of [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ]) {
      const x = op.x + lx * Math.cos(r) - ly * Math.sin(r);
      const y = op.y + lx * Math.sin(r) + ly * Math.cos(r);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (!Number.isFinite(x0)) return null;
  const pad = 6;
  x0 = Math.max(0, x0 - pad);
  x1 = Math.min(pageW, x1 + pad);
  y0 = Math.max(0, y0 - pad);
  y1 = Math.min(pageH, y1 + pad);
  return {
    left: (x0 / pageW) * 100,
    top: (1 - y1 / pageH) * 100,
    width: Math.max(4, ((x1 - x0) / pageW) * 100),
    height: Math.max(4, ((y1 - y0) / pageH) * 100),
  };
}

/** Interactive image watermark studio: 24 PDF-parity styles, drag/resize/rotate handles, 3x3 alignment grid, and multi-image preview. */
export function ImageWatermarkAssist({ files, values, onChange, disabled }: Props) {
  const { t } = useOptionalI18n();
  const [activeIdx, setActiveIdx] = useState(0);
  const idx = activeIdx < files.length ? activeIdx : 0;
  const file = files[idx];
  const url = useStrictObjectUrl(file);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [dragging, setDragging] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    mode: "move" | "size" | "rotate";
    sx: number;
    sy: number;
    startOffset: { x: number; y: number };
    startSize: number;
    startDist: number;
  } | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setNat(null);
  }, [file]);

  const styleId = typeof values.style === "string" && values.style ? values.style : DEFAULT_WATERMARK_STYLE;
  const prevStyleRef = useRef(styleId);
  useEffect(() => {
    if (prevStyleRef.current === styleId) return;
    prevStyleRef.current = styleId;
    const st = watermarkStyleById(styleId);
    onChange({
      ...values,
      style: st.id,
      angle: st.rotation,
      opacity: Math.round((st.opacity ?? 0.35) * 100),
      ...(st.color ? { color: st.color } : {}),
      offset_x: 0,
      offset_y: 0,
    });
  }, [styleId, values, onChange]);
  const style = watermarkStyleById(styleId);
  const font = (typeof values.font === "string" ? values.font : "sans") as WatermarkFont;
  const text = String(values.text ?? "").trim() || "CONFIDENTIAL";
  const color = String(values.color ?? style.color ?? "#ffffff");
  const sizePct = Math.max(1, Math.min(50, num(values.size, 8)));
  const opacityPct = Math.max(5, Math.min(100, num(values.opacity, Math.round((style.opacity ?? 0.35) * 100))));
  const angle =
    values.angle === undefined || values.angle === "" ? style.rotation : Math.max(-180, Math.min(180, num(values.angle, style.rotation)));
  const offsetX = Math.max(-80, Math.min(80, num(values.offset_x, 0)));
  const offsetY = Math.max(-80, Math.min(80, num(values.offset_y, 0)));
  const shadow = values.shadow !== false;
  const outline = values.outline === true;
  const outlineColor = String(values.outline_color ?? "#000000");

  const pageW = nat?.w ?? 800;
  const pageH = nat?.h ?? 600;
  const baseSize = Math.max(8, Math.round(Math.min(pageW, pageH) * (sizePct / 100)));
  const ops = layoutWatermark({
    text,
    style,
    baseSize,
    opacity: opacityPct / 100,
    angle,
    color,
    font,
    offsetX,
    offsetY,
    pageW,
    pageH,
    measure: (sz) => measureText(text, font, sz, true),
  });

  const noBox = style.kind === "tile";
  const box = !noBox && ops.length ? boxOf(ops, pageW, pageH) : null;
  const moved = Math.abs(offsetX) > 0.01 || Math.abs(offsetY) > 0.01;

  const centerPx = () => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || !box) return null;
    return {
      x: r.left + ((box.left + box.width / 2) / 100) * r.width,
      y: r.top + ((box.top + box.height / 2) / 100) * r.height,
    };
  };

  const begin = (mode: "move" | "size" | "rotate") => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore in environments without pointer capture
    }
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    const c = centerPx();
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    dragRef.current = {
      mode,
      sx: e.clientX,
      sy: e.clientY,
      startOffset: { x: offsetX, y: offsetY },
      startSize: sizePct,
      startDist: c ? Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1 : 1,
    };
    setDragging(true);
  };

  const move = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const rect = boxRef.current?.getBoundingClientRect();
    if (!d || !rect || !rect.width || !rect.height) return;
    if (d.mode === "move") {
      const clamp = (v: number) => Math.max(-80, Math.min(80, Math.round(v * 10) / 10));
      onChange({
        ...values,
        offset_x: clamp(d.startOffset.x + ((e.clientX - d.sx) / rect.width) * 100),
        offset_y: clamp(d.startOffset.y + ((e.clientY - d.sy) / rect.height) * 100),
      });
      return;
    }
    const c = centerPx();
    if (!c) return;
    if (d.mode === "size") {
      const f = (Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1) / d.startDist;
      onChange({
        ...values,
        size: Math.round(Math.max(1, Math.min(50, d.startSize * f))),
      });
    } else if (d.mode === "rotate") {
      let deg = (Math.atan2(-(e.clientY - c.y), e.clientX - c.x) * 180) / Math.PI - 90;
      if (!e.shiftKey) deg = Math.round(deg / 5) * 5;
      deg = ((((deg + 180) % 360) + 360) % 360) - 180;
      onChange({ ...values, angle: deg });
    }
  };

  const up = () => {
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="watermark-assist">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/30 p-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {files.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" data-testid="wm-file-switcher">
              {files.map((f, i) => (
                <AppButton
                  key={`${f.name}-${i}`}
                  type="button"
                  size="sm"
                  variant={i === idx ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => {
                    setActiveIdx(i);
                    if (values.apply_to === "current") onChange({ ...values, target_index: i });
                  }}
                  data-testid={`wm-file-pill-${i}`}
                  className="h-[var(--control-sm)] max-w-[11rem] truncate px-2.5 text-xs"
                >
                  {f.name}
                </AppButton>
              ))}
            </div>
          )}
          <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground" data-testid="wm-dims">
            {nat ? `${nat.w} × ${nat.h} px` : file?.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {files.length > 1 && (
            <>
              <AppButton
                type="button"
                size="sm"
                variant={values.apply_to !== "current" ? "default" : "outline"}
                disabled={disabled}
                onClick={() => onChange({ ...values, apply_to: "all" })}
                leftIcon={<Files className="h-3.5 w-3.5" />}
                data-testid="wm-apply-all"
                className="h-[var(--control-sm)] px-2.5 text-xs"
              >
                {t("toolUi.applyAll")}
              </AppButton>
              <AppButton
                type="button"
                size="sm"
                variant={values.apply_to === "current" ? "default" : "outline"}
                disabled={disabled}
                onClick={() => onChange({ ...values, apply_to: "current", target_index: idx })}
                leftIcon={<FileIcon className="h-3.5 w-3.5" />}
                data-testid="wm-only-current"
                className="h-[var(--control-sm)] px-2.5 text-xs"
              >
                {t("toolUi.onlyThisImage")}
              </AppButton>
            </>
          )}
          <AppButton
            type="button"
            size="sm"
            variant={showGrid ? "default" : "outline"}
            disabled={disabled}
            onClick={() => setShowGrid((g) => !g)}
            leftIcon={<Grid3X3 className="h-3.5 w-3.5" />}
            data-testid="wm-grid-toggle"
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            {t("toolAssist.grid")}
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            aria-label={t("toolUi.rotate15")}
            onClick={() =>
              onChange({
                ...values,
                angle: ((((angle + 15 + 180) % 360) + 360) % 360) - 180,
              })
            }
            leftIcon={<RotateCw className="h-3.5 w-3.5" />}
            data-testid="wm-rotate-15"
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            +15°
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !moved}
            onClick={() => onChange({ ...values, offset_x: 0, offset_y: 0 })}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            data-testid="wm-reset-pos"
            className="h-[var(--control-sm)] px-2.5 text-xs"
          >
            {t("toolUi.reset")}
          </AppButton>
        </div>
      </div>

      <div className="mx-auto w-full max-w-lg overflow-hidden rounded-xl border border-border/70 bg-muted/40 p-2">
        <div
          ref={boxRef}
          data-testid="wm-preview-stage"
          className={cn(
            "relative mx-auto w-full select-none overflow-hidden rounded-lg bg-black/40",
            !disabled && "cursor-move touch-none",
          )}
          style={nat ? { aspectRatio: `${nat.w} / ${nat.h}` } : undefined}
          onPointerDown={noBox ? begin("move") : undefined}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {url && (
            <AppImage
              local
              src={url}
              alt={t("toolUi.preview")}
              draggable={false}
              className="pointer-events-none block w-full"
              onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            />
          )}

          {showGrid && (
            <div
              className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
              data-testid="wm-grid-overlay"
              aria-hidden="true"
            >
              {Array.from({ length: 9 }, (_, i) => (
                <div key={i} className="border border-dashed border-white/35" />
              ))}
            </div>
          )}

          <OverlaySvg ops={ops} pageW={pageW} pageH={pageH} shadow={shadow} outline={outline} outlineColor={outlineColor} />

          {!disabled && box && (
            <div
              data-testid="wm-drag-box"
              onPointerDown={begin("move")}
              className={cn(
                "absolute z-[5] rounded-sm border-2 border-dashed border-primary transition-colors",
                dragging ? "bg-primary/15" : "bg-transparent",
              )}
              style={{
                left: `${box.left}%`,
                top: `${box.top}%`,
                width: `${box.width}%`,
                height: `${box.height}%`,
                cursor: "move",
              }}
            >
              <span
                data-testid="wm-rotate-handle"
                title={t("toolUi.dragRotate")}
                onPointerDown={begin("rotate")}
                className="absolute -top-5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 cursor-grab touch-none rounded-full border-2 border-white bg-primary shadow"
              />
              <span
                data-testid="wm-resize-handle"
                title={t("toolUi.dragResize")}
                onPointerDown={begin("size")}
                className="absolute -bottom-2 -right-2 h-3.5 w-3.5 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-primary shadow"
              />
            </div>
          )}
        </div>
      </div>

      <p className="text-center text-[11px] text-muted-foreground">
        {noBox ? t("toolAssist.watermarkHintPattern") : t("toolAssist.watermarkHintBox")}
      </p>
    </div>
  );
}
