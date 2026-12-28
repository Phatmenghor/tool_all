"use client";

/* The small tool-specific helpers that sit above the generated controls: crop aspect presets, resize presets and target size, what metadata a photo carries. */
import { useEffect, useState } from "react";
import { withDefaults, type OptionValues } from "@/components/tools/options-form";
import { AppButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { computeResizeTarget } from "@/tools/client/image/transform";
import { Chip } from "./image-controls";
import { CROP_ASPECTS, RESIZE_PERCENT_PRESETS, RESIZE_WIDTH_PRESETS } from "./image-tool-config";
import type { Rect, Size } from "./image-view-math";

export interface ExtrasProps {
  fields: OptionField[];
  values: OptionValues;
  setValues: (v: OptionValues) => void;
  orig: Size | null;
  file: File | null;
  aspectId: string;
  onAspect: (id: string, ratio: number | null) => void;
  cropRect: Rect | null;
  onResetCrop: () => void;
}

/** Extra controls for the crop tool. */
export function CropExtras({
  aspectId,
  onAspect,
  orig,
  cropRect,
  onResetCrop,
}: Pick<ExtrasProps, "aspectId" | "onAspect" | "orig" | "cropRect" | "onResetCrop">) {
  const { t } = useOptionalI18n();
  return (
    <div className="space-y-3" data-testid="crop-extras">
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("imageStudio.aspect")}</p>
        <div role="radiogroup" aria-label={t("imageStudio.aspect")} className="flex flex-wrap gap-1.5">
          {CROP_ASPECTS.map((a) => (
            <Chip
              key={a.id}
              role="radio"
              active={aspectId === a.id}
              disabled={a.ratio === "original" && !orig}
              onClick={() => onAspect(a.id, a.ratio === "original" ? (orig ? orig.w / orig.h : null) : a.ratio)}
            >
              {a.id === "free" ? t("imageStudio.free") : a.id === "original" ? t("imageStudio.originalRatio") : a.label}
            </Chip>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground">
        <span className="tabular-nums" data-testid="crop-readout">
          {cropRect ? t("imageStudio.cropSize", { w: Math.round(cropRect.w), h: Math.round(cropRect.h) }) : "—"}
        </span>
        <AppButton
          type="button"
          size="sm"
          variant="ghost"
          onClick={onResetCrop}
          className="h-7 text-muted-foreground hover:bg-accent hover:text-foreground"
          data-testid="crop-reset"
        >
          {t("imageStudio.resetCrop")}
        </AppButton>
      </div>
    </div>
  );
}

/** Extra controls for the resize tool. */
export function ResizeExtras({ fields, values, setValues, orig }: Pick<ExtrasProps, "fields" | "values" | "setValues" | "orig">) {
  const { t } = useOptionalI18n();
  let target: string | null = null;
  if (orig) {
    try {
      const [w, h] = computeResizeTarget(orig.w, orig.h, withDefaults(fields, values));
      target = `${orig.w} × ${orig.h} → ${w} × ${h} px`;
    } catch (e) {
      target = e instanceof Error ? e.message : null;
    }
  }
  const pct = Number(values.percent ?? fields.find((f) => f.name === "percent")?.default ?? 100);
  const mode = String(values.mode ?? fields.find((f) => f.name === "mode")?.default ?? "percent");
  const width = Number(values.width ?? 0);
  return (
    <div className="space-y-3" data-testid="resize-extras">
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("imageStudio.byPercent")}</p>
        <div className="flex flex-wrap gap-1.5">
          {RESIZE_PERCENT_PRESETS.map((p) => (
            <Chip key={p} active={mode === "percent" && pct === p} onClick={() => setValues({ ...values, mode: "percent", percent: p })}>
              {p}%
            </Chip>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("imageStudio.byWidth")}</p>
        <div className="flex flex-wrap gap-1.5">
          {RESIZE_WIDTH_PRESETS.map((w) => (
            <Chip
              key={w}
              active={mode === "pixels" && width === w && !values.height}
              onClick={() => setValues({ ...values, mode: "pixels", width: w, height: undefined, keep_aspect: true })}
            >
              {w} px
            </Chip>
          ))}
        </div>
      </div>
      {target && (
        <p className="rounded-md bg-muted px-2.5 py-2 text-xs tabular-nums text-foreground" data-testid="resize-target">
          {target}
        </p>
      )}
    </div>
  );
}

interface MetaFound {
  exif: number;
  gps: boolean;
  camera: string | null;
}

/** Extra controls for the metadata strip tool. */
export function StripExtras({ file }: Pick<ExtrasProps, "file">) {
  const { t } = useOptionalI18n();
  const [found, setFound] = useState<{ file: File; meta: MetaFound | null } | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true;
    void (async () => {
      try {
        const { exifReport } = await import("@/tools/client/shared/exif");
        const { exif, gps } = exifReport(new Uint8Array(await file.arrayBuffer()));
        const make = [exif.get("Make"), exif.get("Model")].filter((v) => typeof v === "string" && v).join(" ");
        if (live) setFound({ file, meta: { exif: exif.size, gps: gps.size > 0, camera: make || null } });
      } catch {
        if (live) setFound({ file, meta: null });
      }
    })();
    return () => {
      live = false;
    };
  }, [file]);
  if (!file) return null;
  const meta = found?.file === file ? found.meta : null;
  return (
    <div className="rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground" data-testid="strip-extras">
      <p className="mb-1 font-medium text-foreground">{t("imageStudio.metaFound")}</p>
      {meta && (meta.exif > 0 || meta.gps) ? (
        <ul className="space-y-0.5">
          {meta.exif > 0 && <li>{t("imageStudio.metaExif", { count: meta.exif })}</li>}
          {meta.camera && <li>{meta.camera}</li>}
          {meta.gps && <li className="text-warning">{t("imageStudio.metaGps")}</li>}
        </ul>
      ) : (
        <p className="text-muted-foreground">{t("imageStudio.metaNone")}</p>
      )}
    </div>
  );
}
