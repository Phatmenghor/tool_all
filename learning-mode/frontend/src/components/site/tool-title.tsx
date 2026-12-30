"use client";

import { ChevronDown } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AppButton, AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

/** A title is clipped when it overflows sideways (one-line, wider screens) or is cut after its second line (phone). */
export function isTitleClipped(
  text: { scrollWidth: number; scrollHeight: number; clientHeight: number },
  container: { clientWidth: number },
): boolean {
  return text.scrollWidth > container.clientWidth || text.scrollHeight > text.clientHeight + 1;
}

/** Keep titles compact, with a keyboard and touch disclosure when the text clips. */
export function ToolTitle({
  title,
  as,
  className,
  children,
}: {
  title: string;
  as: "h1" | "h2" | "h3";
  className?: string;
  children?: ReactNode;
}) {
  const Heading = as;
  const { t } = useOptionalI18n();
  const row = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [clipped, setClipped] = useState(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const container = row.current;
    const text = heading.current;
    if (!container || !text) return;
    const update = () => {
      // Measure against the whole slot so the disclosure itself cannot keep it clipped.
      setClipped(isTitleClipped(text, container));
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    observer?.observe(container);
    observer?.observe(text);
    return () => observer?.disconnect();
  }, [title]);

  return (
    <div ref={row} className={cn("flex min-w-0 items-center gap-1", className)}>
      {/* Page and card titles may take a second line, so long and Khmer names stay readable; a panel title (h2) stays on one line. */}
      <Heading
        ref={heading}
        title={title}
        className={cn("line-clamp-2 min-w-0 flex-1 break-words", as === "h2" && "sm:line-clamp-none sm:truncate")}
      >
        {children ?? title}
      </Heading>
      {(clipped || open) && (
        <AppPopover open={open} onOpenChange={setOpen}>
          <AppPopoverTrigger asChild>
            <AppButton type="button" size="icon" variant="ghost" className="relative z-10 shrink-0" aria-label={t("studio.fullToolTitle")}>
              <ChevronDown aria-hidden="true" className="size-4" />
            </AppButton>
          </AppPopoverTrigger>
          <AppPopoverContent className="w-max max-w-[calc(100vw-2rem)] break-words" aria-label={t("studio.fullToolTitle")}>
            {title}
          </AppPopoverContent>
        </AppPopover>
      )}
    </div>
  );
}
