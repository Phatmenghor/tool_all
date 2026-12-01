import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/utils";

export interface AppImageProps extends ImageProps {
  frameClassName?: string;
}

/* Application-level Image wrapping next/image with consistent framing and smooth rendering. */
export function AppImage({ className, frameClassName, alt, ...props }: AppImageProps) {
  if (frameClassName) {
    return (
      <div className={cn("relative overflow-hidden rounded-2xl border border-[var(--border-subtle-hex)] bg-[var(--bg-surface)]/80", frameClassName)}>
        <Image alt={alt} className={cn("h-auto w-full object-cover", className)} {...props} />
      </div>
    );
  }
  return <Image alt={alt} className={cn("h-auto w-full object-cover", className)} {...props} />;
}
