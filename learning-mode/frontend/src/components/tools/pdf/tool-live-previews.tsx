"use client";

/** Tool live previews component (pdf area). */
import { File as FileIcon, Files } from "lucide-react";
import { useEffect, useState } from "react";
import { AppButton } from "@/components/custom";
import { LivePagePreview } from "@/components/tools/pdf/live-page-preview";
import { measureText } from "@/components/tools/pdf/overlay-svg";
import { parsePageSelection } from "@/tools/pdf/pdf-shared";
import { formatPageNumber, layoutPageNumber, layoutWatermark, watermarkStyleById, type WatermarkFont } from "@/tools/pdf/watermark-styles";
import { PdfFileSwitcher } from "./pdf-file-switcher";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

export interface PreviewItem {
  id: string;
  name: string;
  file: File;
  pageCount: number;
  password?: string;
}

interface Common {
  items: PreviewItem[];
  values: Record<string, unknown>;
  setValues: (patch: Record<string, unknown>) => void;
  disabled?: boolean;
}

const num = (v: unknown, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== "" && v !== undefined && v !== null ? Number(v) : d;

function safeParsePages(spec: string, total: number): number[] {
  try {
    return parsePageSelection(spec, total);
  } catch {
    return [];
  }
}

/** PDF picker + page state shared by both previews. */
function usePreviewTarget(items: PreviewItem[]) {
  const tr = usePdfUi();
  const [idx, setIdx] = useState(0);
  const [page, setPage] = useState(1);
  const cur = items[Math.min(idx, Math.max(0, items.length - 1))];
  const pageCount = cur?.pageCount ?? 1;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setPage((p) => Math.min(Math.max(1, p), pageCount));
  }, [pageCount]);
  const swap = (
    <PdfFileSwitcher
      compact
      ariaLabel={tr("Swap PDF")}
      testId="preview-swap-pdf"
      items={items}
      index={Math.min(idx, Math.max(0, items.length - 1))}
      onIndexChange={(v) => {
        setIdx(v);
        setPage(1);
      }}
    />
  );
  return { cur, pageCount, page, setPage, swap };
}

export function WatermarkLivePreview({ items, values, setValues, disabled }: Common) {
  const tr = usePdfUi();
  const { cur, pageCount, page, setPage, swap } = usePreviewTarget(items);
  const styleIds = (
    typeof values.styles === "string" && values.styles ? values.styles : typeof values.style === "string" ? values.style : ""
  )
    .split(",")
    .filter(Boolean);
  const styles = (styleIds.length ? styleIds : [undefined]).map((id) => watermarkStyleById(id));
  const style = styles[styles.length - 1];
  const font = (typeof values.font === "string" ? values.font : "sans") as WatermarkFont;
  const text = String(values.text ?? "").trim() || "CONFIDENTIAL";
  const pages = String(values.pages ?? "");
  const indices = safeParsePages(pages, pageCount);
  const included = new Set(indices.map((i) => i + 1));
  const noMatch = Boolean(pages.trim()) && indices.length === 0;
  const only = pages.trim() === String(page);
  const rawOpacity = num(values.opacity, Math.round((style.opacity ?? 0.35) * 100));
  const normOpacity = Math.max(0.05, Math.min(1, rawOpacity > 1 ? rawOpacity / 100 : rawOpacity));
  return (
    <LivePagePreview
      pdf={cur?.file ?? null}
      password={cur?.password}
      pageCount={pageCount}
      page={page}
      onPageChange={setPage}
      disabled={disabled}
      skipped={!included.has(page)}
      skippedText={
        noMatch ? tr("No pages match “{{spec}}” in this {{total}}-page PDF.", { spec: pages.trim(), total: pageCount }) : undefined
      }
      shadow={values.shadow !== false}
      outline={values.outline === true}
      outlineColor={String(values.outlineColor ?? "#000000")}
      offset={{ x: num(values.offsetX, 0), y: num(values.offsetY, 0) }}
      onOffsetChange={(o) => setValues({ offsetX: o.x, offsetY: o.y })}
      noBox={style.kind === "tile"}
      size={{ value: num(values.fontSize, 44), min: 12, max: 120, onChange: (v) => setValues({ fontSize: v }) }}
      angle={{ value: num(values.rotation, style.rotation), onChange: (d) => setValues({ rotation: d }) }}
      toolbar={
        <>
          {swap}
          <AppButton
            type="button"
            size="sm"
            variant={pages.trim() === "" ? "default" : "ghost"}
            disabled={disabled}
            aria-label={tr("Apply to all")}
            aria-pressed={pages.trim() === ""}
            title={tr("Apply to all pages")}
            data-testid="wm-pdf-apply-all"
            leftIcon={<Files className="h-3.5 w-3.5" />}
            onClick={() => setValues({ pages: "" })}
            className="h-[var(--control-sm)] px-2 text-xs"
          >
            {tr("Apply to all")}
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant={only ? "default" : "ghost"}
            disabled={disabled}
            aria-label={tr("Only this page")}
            aria-pressed={only}
            title={tr("Only this page")}
            data-testid="wm-pdf-only-page"
            leftIcon={<FileIcon className="h-3.5 w-3.5" />}
            onClick={() => setValues({ pages: String(page) })}
            className="h-[var(--control-sm)] px-2 text-xs"
          >
            {tr("Only this page")}
          </AppButton>
        </>
      }
      buildOps={(w, h) =>
        styles.flatMap((st) =>
          layoutWatermark({
            text,
            style: st,
            baseSize: Math.max(10, Math.min(120, num(values.fontSize, 44))),
            opacity: normOpacity,
            angle: values.rotation === undefined || values.rotation === "" ? st.rotation : num(values.rotation, st.rotation),
            color: String(values.colorHex ?? "#64748b"),
            font,
            offsetX: num(values.offsetX, 0),
            offsetY: num(values.offsetY, 0),
            pageW: w,
            pageH: h,
            measure: (sz) => measureText(text, font, sz),
          }),
        )
      }
    />
  );
}

export function PageNumberLivePreview({ items, values, setValues, disabled }: Common) {
  const tr = usePdfUi();
  const { cur, pageCount, page, setPage, swap } = usePreviewTarget(items);
  const pages = String(values.pages ?? "");
  const indices = safeParsePages(pages, pageCount);
  const pos = indices.indexOf(page - 1);
  const noMatch = Boolean(pages.trim()) && indices.length === 0;
  const start = num(values.startNumber, 1);
  const fmt = String(values.format ?? "n-of-total");
  const n = start + Math.max(0, pos);
  const text = formatPageNumber(fmt, n, start + Math.max(1, indices.length) - 1);
  return (
    <LivePagePreview
      pdf={cur?.file ?? null}
      password={cur?.password}
      pageCount={pageCount}
      page={page}
      onPageChange={setPage}
      disabled={disabled}
      bold={false}
      skipped={pos < 0}
      skippedText={
        noMatch ? tr("No pages match “{{spec}}” in this {{total}}-page PDF.", { spec: pages.trim(), total: pageCount }) : undefined
      }
      offset={{ x: num(values.offsetX, 0), y: num(values.offsetY, 0) }}
      onOffsetChange={(o) => setValues({ offsetX: o.x, offsetY: o.y })}
      toolbar={swap}
      size={{ value: num(values.fontSize, 11), min: 6, max: 48, onChange: (v) => setValues({ fontSize: v }) }}
      hint={tr("This page's own number. Drag it anywhere on the page.")}
      buildOps={(w, h) =>
        layoutPageNumber({
          text,
          position: String(values.position ?? "bottom-center") as "bottom-center",
          size: Math.max(6, Math.min(48, num(values.fontSize, 11))),
          margin: Math.max(8, Math.min(120, num(values.margin, 24))),
          color: String(values.colorHex ?? "#2e2e38"),
          offsetX: num(values.offsetX, 0),
          offsetY: num(values.offsetY, 0),
          pageW: w,
          pageH: h,
          measure: (sz) => measureText(text, "sans", sz, false),
        })
      }
    />
  );
}
