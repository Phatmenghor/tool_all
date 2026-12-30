"use client";

/* AppImage: the ONE image component for the whole app.
 * - accepts stored images (/media/... paths or Resource Storage URLs), http(s) URLs and local /images paths
 * - picks the right stored size (sm / md / o) and a responsive srcSet
 * - falls back to /images/no-image.svg when there is no src or it fails to load
 * - fades in once loaded and shows a soft skeleton while loading */
"use client";

import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { mediaSrcSet, mediaUrl, type ImageSize } from "@/lib/media";
import { cn } from "@/lib/utils";

const NO_IMAGE_SRC = "/images/no-image.svg";

export interface AppImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> {
  src?: string | null;
  alt: string;
  /** Which stored size to load (stored images only). */
  size?: ImageSize;
  /** Add a responsive srcSet (160w / 640w / 1600w) for stored images. */
  responsive?: boolean;
  fallbackSrc?: string;
  /** Wrapper classes; when set the image is rendered inside a rounded frame. */
  frameClassName?: string;
  /** Load eagerly with high priority (above-the-fold images). */
  priority?: boolean;
  objectFit?: "cover" | "contain" | "none";
  /** User-supplied blob/data preview: no fade-in, no object-fit class, loads eagerly unless `loading` is set. */
  local?: boolean;
}

export function AppImage({
  src,
  alt,
  size = "o",
  responsive = false,
  fallbackSrc = NO_IMAGE_SRC,
  frameClassName,
  priority = false,
  objectFit,
  local = false,
  loading,
  className,
  onLoad,
  onError,
  ...rest
}: AppImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setFailed(false);
    // An image can finish loading before React hydrates, and then onLoad never fires here.
    const node = imgRef.current;
    setLoaded(!!node?.complete && node.naturalWidth > 0);
  }, [src]);

  const useFallback = !src || failed;
  const resolved = useFallback ? fallbackSrc : mediaUrl(src, size);
  const srcSet = !useFallback && responsive ? mediaSrcSet(src) : undefined;

  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...rest}
      ref={imgRef}
      src={resolved}
      srcSet={srcSet}
      alt={alt}
      loading={loading ?? (priority || local ? "eager" : "lazy")}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
      onError={(e) => {
        if (!failed) setFailed(true);
        onError?.(e);
      }}
      className={cn(
        !local && "transition-opacity duration-200",
        (objectFit ?? (local ? "none" : "cover")) === "cover" && "object-cover",
        objectFit === "contain" && "object-contain",
        !local && (loaded || useFallback ? "opacity-100" : "opacity-0"),
        frameClassName ? "h-full w-full" : "",
        className,
      )}
    />
  );

  if (!frameClassName) return img;
  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-muted", !loaded && !useFallback && "animate-pulse", frameClassName)}>
      {img}
    </div>
  );
}
