"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { renderPdfPagesToImages } from "@/tools/pdf/pdf-shared";

/** Lazy thumbnail hook: renders a low-DPI JPEG thumbnail once the page card scrolls into view. */
export function usePdfPageThumb(file: File | null, page: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [ratio, setRatio] = useState(1.414);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen || !file) return;
    let cancelled = false;
    let u: string | null = null;
    setUrl(null);
    renderPdfPagesToImages(file, "thumb", { pages: String(page), dpi: 36, format: "jpeg" })
      .then(([r]) => {
        if (cancelled || !r) return;
        u = URL.createObjectURL(r.blob);
        setRatio(r.height / Math.max(1, r.width));
        setUrl(u);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (u) URL.revokeObjectURL(u);
    };
  }, [seen, file, page]);

  return { ref, url, ratio };
}

/** Lazy PDF page thumbnail frame with aspect-ratio lock and spinner fallback. */
export function PdfPageThumb({
  file,
  page,
  children,
  className,
  ...rest
}: {
  file: File | null;
  page: number;
  children?: ReactNode;
  className?: string;
} & HTMLAttributes<HTMLDivElement>) {
  const { ref, url, ratio } = usePdfPageThumb(file, page);
  return (
    <div
      ref={ref}
      className={cn("relative w-full overflow-hidden rounded-md border bg-white shadow-sm", className)}
      style={{ aspectRatio: `1 / ${ratio}` }}
      {...rest}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" draggable={false} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        </div>
      )}
      {children}
    </div>
  );
}
