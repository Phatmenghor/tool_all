"use client";

import { File as FileIcon, Files } from "lucide-react";
import { useEffect, useState } from "react";
import { AppButton, AppSelect } from "@/components/custom";
import { LivePagePreview } from "@/components/tools/pdf/live-page-preview";
import { measureText } from "@/components/tools/pdf/overlay-svg";
import { parsePageSelection } from "@/tools/pdf/pdf-shared";
import { formatPageNumber, layoutPageNumber, layoutWatermark, watermarkStyleById, type WatermarkFont } from "@/tools/pdf/watermark-styles";

export interface PreviewItem { id: string; name: string; file: File; pageCount: number }

interface Common {
  items: PreviewItem[];
  values: Record<string, unknown>;
  setValues: (patch: Record<string, unknown>) => void;
  disabled?: boolean;
}

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== "" && v !== undefined && v !== null ? Number(v) : d);

/** PDF picker + page state shared by both previews. */
function usePreviewTarget(items: PreviewItem[]) {
  const [idx, setIdx] = useState(0);
  const [page, setPage] = useState(1);
  const cur = items[Math.min(idx, Math.max(0, items.length - 1))];
  const pageCount = cur?.pageCount ?? 1;
  useEffect(() => { setPage((p) => Math.min(Math.max(1, p), pageCount)); }, [pageCount]);
  const swap = items.length > 1 && (
    <AppSelect size="sm" aria-label="Swap PDF" value={String(Math.min(idx, items.length - 1))} onValueChange={(v) => { setIdx(Number(v)); setPage(1); }}
      options={items.map((f, i) => ({ value: String(i), label: f.name }))} />
  );
  return { cur, pageCount, page, setPage, swap };
}

export function WatermarkLivePreview({ items, values, setValues, disabled }: Common) {
  const { cur, pageCount, page, setPage, swap } = usePreviewTarget(items);
  const style = watermarkStyleById(typeof values.style === "string" ? values.style : undefined);
  const font = (typeof values.font === "string" ? values.font : "sans") as WatermarkFont;
  const text = String(values.text ?? "").trim() || "CONFIDENTIAL";
  const pages = String(values.pages ?? "");
  const included = new Set(parsePageSelection(pages, pageCount).map((i) => i + 1));
  const only = pages.trim() === String(page);
  return (
    <LivePagePreview
      pdf={cur?.file ?? null}
      pageCount={pageCount}
      page={page}
      onPageChange={setPage}
      disabled={disabled}
      skipped={!included.has(page)}
      offset={{ x: num(values.offsetX, 0), y: num(values.offsetY, 0) }}
      onOffsetChange={(o) => setValues({ offsetX: o.x, offsetY: o.y })}
      noBox={style.kind === "tile"}
      size={{ value: num(values.fontSize, 44), min: 12, max: 120, onChange: (v) => setValues({ fontSize: v }) }}
      angle={{ value: num(values.rotation, style.rotation), onChange: (d) => setValues({ rotation: d }) }}
      toolbar={
        <>
          {swap}
          <AppButton type="button" size="sm" variant={pages.trim() === "" ? "default" : "ghost"} disabled={disabled} aria-label="All pages" title="Apply to all pages" onClick={() => setValues({ pages: "" })}><Files className="h-4 w-4" /></AppButton>
          <AppButton type="button" size="sm" variant={only ? "default" : "ghost"} disabled={disabled} aria-label="Only this page" title="Only this page" onClick={() => setValues({ pages: String(page) })}><FileIcon className="h-4 w-4" /></AppButton>
        </>
      }
      buildOps={(w, h) =>
        layoutWatermark({
          text, style, baseSize: Math.max(10, Math.min(120, num(values.fontSize, 44))), opacity: num(values.opacity, style.opacity ?? 0.25),
          angle: values.rotation === undefined || values.rotation === "" ? style.rotation : num(values.rotation, style.rotation),
          color: String(values.colorHex ?? "#64748b"), font, offsetX: num(values.offsetX, 0), offsetY: num(values.offsetY, 0), pageW: w, pageH: h,
          measure: (sz) => measureText(text, font, sz),
        })
      }
    />
  );
}

export function PageNumberLivePreview({ items, values, setValues, disabled }: Common) {
  const { cur, pageCount, page, setPage, swap } = usePreviewTarget(items);
  const pages = String(values.pages ?? "");
  const indices = parsePageSelection(pages, pageCount);
  const pos = indices.indexOf(page - 1);
  const start = Number.isFinite(Number(values.startNumber)) ? Number(values.startNumber) : 1;
  const fmt = String(values.format ?? "n-of-total");
  const n = start + Math.max(0, pos);
  const text = formatPageNumber(fmt, n, start + indices.length - 1);
  return (
    <LivePagePreview
      pdf={cur?.file ?? null}
      pageCount={pageCount}
      page={page}
      onPageChange={setPage}
      disabled={disabled}
      bold={false}
      skipped={pos < 0}
      offset={{ x: num(values.offsetX, 0), y: num(values.offsetY, 0) }}
      onOffsetChange={(o) => setValues({ offsetX: o.x, offsetY: o.y })}
      toolbar={swap}
      size={{ value: num(values.fontSize, 11), min: 6, max: 48, onChange: (v) => setValues({ fontSize: v }) }}
      hint="This page's own number. Drag it anywhere on the page."
      buildOps={(w, h) =>
        layoutPageNumber({
          text, position: (String(values.position ?? "bottom-center")) as "bottom-center", size: Math.max(6, Math.min(48, num(values.fontSize, 11))), margin: Math.max(8, Math.min(120, num(values.margin, 24))),
          color: String(values.colorHex ?? "#2e2e38"), offsetX: num(values.offsetX, 0), offsetY: num(values.offsetY, 0), pageW: w, pageH: h, measure: (sz) => measureText(text, "sans", sz, false),
        })
      }
    />
  );
}
