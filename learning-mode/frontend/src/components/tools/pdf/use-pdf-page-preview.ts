"use client";

/* Helpers shared by the PDF page previews (live preview, signature editor): one rendered page as a picture. */
import { useEffect, useState } from "react";
import { renderPdfPagesToImages } from "@/tools/pdf/pdf-shared";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface PagePreview {
  url: string;
  /** height / width */ ratio: number;
  /** page width in PDF points */ widthPt: number;
}

/** Renders one PDF page as a picture for the placers (96 dpi is plenty for an on-screen preview). */
export function usePdfPagePreview(pdf: File | null, pageNo: number, password?: string): { page: PagePreview | null; error: boolean } {
  const [page, setPage] = useState<PagePreview | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!pdf) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setPage(null);
      setError(false);
      return;
    }
    let cancelled = false;
    let url: string | null = null;
    setError(false);
    setPage(null);
    renderPdfPagesToImages(pdf, "preview", { pages: String(pageNo), dpi: 96, format: "png", password })
      .then(([r]) => {
        if (cancelled || !r) return;
        url = URL.createObjectURL(r.blob);
        setPage({ url, ratio: r.height / Math.max(1, r.width), widthPt: (r.width * 72) / 96 });
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [pdf, pageNo, password]);
  return { page, error };
}
