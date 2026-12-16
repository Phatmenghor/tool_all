"use client";

import { Check, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { AppButton } from "@/components/custom";
import { PreviewModal } from "@/components/tools/preview-modal";
import { renderPdfPagesToImages } from "@/tools/pdf/pdf-shared";
import { PdfFileSwitcher, type PdfSwitcherItem } from "./pdf-file-switcher";

export interface PdfPagePreviewModalProps {
  file: File | null;
  fileName: string;
  pageCount: number;
  page: number | null;
  onPageChange: (page: number | null) => void;
  items?: readonly PdfSwitcherItem[];
  pdfIndex?: number;
  onPdfIndexChange?: (index: number) => void;
  selectable?: boolean;
  isSelected?: boolean;
  onToggleSelected?: (page: number) => void;
}

/** High-DPI full-page PDF preview modal with Prev/Next navigation, keyboard arrows, multi-PDF switching, and page selection toggle. */
export function PdfPagePreviewModal({
  file,
  fileName,
  pageCount,
  page,
  onPageChange,
  items = [],
  pdfIndex = 0,
  onPdfIndexChange,
  selectable = false,
  isSelected = false,
  onToggleSelected,
}: PdfPagePreviewModalProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file || page === null) {
      setUrl(null);
      setBusy(false);
      return;
    }
    let cancelled = false;
    let objUrl: string | null = null;
    setBusy(true);
    renderPdfPagesToImages(file, "preview", { pages: String(page), dpi: 150, format: "png" })
      .then(([r]) => {
        if (cancelled || !r) return;
        objUrl = URL.createObjectURL(r.blob);
        setUrl(objUrl);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [file, page]);

  useEffect(() => {
    if (page === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") onPageChange(page > 1 ? page - 1 : page);
      if (e.key === "ArrowRight") onPageChange(page < pageCount ? page + 1 : page);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, pageCount, onPageChange]);

  return (
    <PreviewModal
      open={page !== null}
      onOpenChange={(open) => {
        if (!open) onPageChange(null);
      }}
      title={fileName}
      subtitle={page !== null ? `Page ${page} of ${pageCount}` : undefined}
      headerActions={
        page !== null ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {items.length > 1 && onPdfIndexChange && (
              <PdfFileSwitcher
                compact
                ariaLabel="Preview PDF"
                testId="preview-modal-pdf-select"
                items={items}
                index={pdfIndex}
                onIndexChange={(idx) => {
                  onPdfIndexChange(idx);
                  onPageChange(1);
                }}
              />
            )}
            {selectable && onToggleSelected && (
              <AppButton
                type="button"
                size="sm"
                data-testid="preview-modal-toggle"
                variant={isSelected ? "default" : "outline"}
                leftIcon={isSelected ? <Check className="h-3.5 w-3.5" /> : undefined}
                onClick={() => onToggleSelected(page)}
              >
                {isSelected ? "Selected" : "Select page"}
              </AppButton>
            )}
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => onPageChange(page > 1 ? page - 1 : page)}
              leftIcon={<ChevronLeft className="h-4 w-4" />}
            />
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              aria-label="Next page"
              disabled={page >= pageCount}
              onClick={() => onPageChange(page < pageCount ? page + 1 : page)}
              leftIcon={<ChevronRight className="h-4 w-4" />}
            />
          </div>
        ) : undefined
      }
    >
      <div className="flex h-full min-h-[260px] items-center justify-center overflow-auto rounded-2xl border border-border/60 bg-background/70 p-3">
        {busy || !url ? (
          <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Rendering page {page}…</span>
          </div>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={url}
            alt={`${fileName} page ${page}`}
            data-testid="preview-modal-page-image"
            className="max-h-full max-w-full rounded-lg border border-border/50 bg-white object-contain shadow-md"
          />
        )}
      </div>
    </PreviewModal>
  );
}
