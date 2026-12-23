"use client";

/* The page you are looking at, large, with previous / next. Sized to its box and redrawn when the box or the turn changes. */
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppButton, AppImage } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { usePageImage } from "./pages-thumb";

interface Props {
  file: Blob | null;
  name?: string;
  password?: string;
  pageCount: number;
  page: number;
  onPage: (n: number) => void;
  /** Degrees to show the page turned (a live Rotate preview). */
  rotation?: number;
  className?: string;
}

/** Large preview of one PDF page. */
export function PagesBigPreview({ file, name, password, pageCount, page, onPage, rotation = 0, className }: Props) {
  const { t } = useOptionalI18n();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(480);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width / 80) * 80;
      setWidth(Math.min(1000, Math.max(240, w)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = Math.min(Math.max(1, page), Math.max(1, pageCount));
  const { img, failed } = usePageImage(file, n, Math.max(200, width - 32), { password, rotation, eager: true });
  const [shown, setShown] = useState<typeof img>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (img) setShown(img);
  }, [img]);
  const view = img ?? shown;

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)} data-testid="pages-big-preview">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-2 py-1">
        <p className="min-w-0 truncate text-xs text-muted-foreground" title={name}>
          {name}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <AppButton
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            disabled={n <= 1}
            aria-label={t("pdfws.prevPage")}
            onClick={() => onPage(n - 1)}
            data-testid="big-prev"
          >
            <ChevronLeft className="h-4 w-4" />
          </AppButton>
          <span className="min-w-[4.5rem] text-center text-xs tabular-nums" data-testid="big-page-label">
            {t("pdfws.pageOf", { page: n, total: pageCount })}
          </span>
          <AppButton
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            disabled={n >= pageCount}
            aria-label={t("pdfws.nextPage")}
            onClick={() => onPage(n + 1)}
            data-testid="big-next"
          >
            <ChevronRight className="h-4 w-4" />
          </AppButton>
        </div>
      </div>
      <div ref={box} className="relative flex min-h-0 flex-1 items-start justify-center overflow-auto bg-muted/30 p-3">
        {view ? (
          <AppImage
            local
            src={view.url}
            alt={t("pdfws.pageLabel", { page: n })}
            className={cn(
              "max-w-full rounded-sm border border-border bg-white shadow-md transition-opacity motion-reduce:transition-none",
              img ? "opacity-100" : "opacity-60",
            )}
            style={{ width: view.width / (typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1) }}
            data-testid="big-page-image"
          />
        ) : failed ? (
          <p className="p-6 text-sm text-destructive">{t("pdfws.cannotDraw")}</p>
        ) : (
          <Loader2 className="mt-10 h-5 w-5 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
