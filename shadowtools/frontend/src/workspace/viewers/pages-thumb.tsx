"use client";

/* One PDF page as an image: loads when it scrolls into view, keeps its aspect ratio while loading, and frees its image when it goes away. */
import { AppImage } from "@/components/custom";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { renderPage, type RenderedPage } from "../lib/pages-render";

interface PageImageOptions {
  password?: string;
  /** Degrees added to the page's own rotation. */
  rotation?: number;
  /** Render at once instead of waiting for the page to scroll into view. */
  eager?: boolean;
}

/** Renders a page of a PDF; `width` is in CSS pixels. `ref` goes on the element whose visibility starts the render. */
export function usePageImage(file: Blob | null, page: number, width: number, { password, rotation = 0, eager }: PageImageOptions = {}) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(Boolean(eager));
  const [img, setImg] = useState<RenderedPage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (seen) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  useEffect(() => {
    if (!seen || !file) return;
    let cancelled = false;
    let made: RenderedPage | null = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setFailed(false);
    renderPage(file, page, width, { password, rotation })
      .then((r) => {
        if (cancelled) URL.revokeObjectURL(r.url);
        else {
          made = r;
          setImg(r);
        }
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made.url);
    };
  }, [seen, file, page, width, password, rotation]);

  return { ref, img, failed };
}

/** A page card image with a fixed aspect-ratio placeholder. Children are laid over the page (badges, checkmarks). */
export function PageThumb({
  file,
  page,
  width = 132,
  password,
  rotation = 0,
  children,
  className,
  ...rest
}: {
  file: Blob | null;
  page: number;
  width?: number;
  password?: string;
  rotation?: number;
  children?: ReactNode;
  className?: string;
} & HTMLAttributes<HTMLDivElement>) {
  const { ref, img, failed } = usePageImage(file, page, width, { password, rotation });
  const ratio = img ? img.height / img.width : 1.414;
  return (
    <div
      ref={ref}
      className={cn("relative w-full overflow-hidden rounded-md border border-border bg-white shadow-sm", className)}
      style={{ aspectRatio: `1 / ${ratio}` }}
      {...rest}
    >
      {img ? (
        <AppImage
          local
          src={img.url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
          {failed ? (
            <span className="text-[10px]">!</span>
          ) : (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          )}
        </div>
      )}
      {children}
    </div>
  );
}
