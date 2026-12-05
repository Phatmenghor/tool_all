"use client";

import { type ReactNode, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Small accessible disclosure used by the tool guide card. The panel is always in the DOM (so crawlers and SSR see the text);
 * collapsing animates grid rows 1fr -> 0fr and marks the panel `inert` so it is skipped by keyboard and screen readers.
 */
export function GuideCollapsible({
  title,
  icon,
  defaultOpen = false,
  variant = "section",
  children,
}: {
  title: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  /** `section` = bolder row for About / Good to know; `item` = lighter row for FAQ questions. */
  variant?: "section" | "item";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div>
      <h3 className="m-0">
        <button
          type="button"
          id={`${id}-trigger`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "flex w-full items-center justify-between gap-3 rounded-lg text-left leading-relaxed transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            variant === "section" ? "py-3 text-sm font-semibold text-foreground" : "py-2.5 text-sm font-medium text-foreground",
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {icon}
            <span className="min-w-0">{title}</span>
          </span>
          <ChevronDown
            className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </h3>
      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-trigger`}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-3 pb-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
        </div>
      </div>
    </div>
  );
}
