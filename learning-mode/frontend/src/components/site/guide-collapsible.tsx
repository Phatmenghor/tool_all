"use client";

import { type ReactNode, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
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
  /** `section` = larger row for About / Good to know; `item` = regular row for FAQ questions. */
  variant?: "section" | "item";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div>
      <h3 title={typeof title === "string" ? title : undefined} className="m-0">
        <AppButton
          bare
          id={`${id}-trigger`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "group -mx-1.5 flex min-h-[var(--control-md)] w-full cursor-pointer select-none items-center justify-between gap-3 rounded-xl px-1.5 py-2 text-left leading-relaxed transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring coarse:min-h-[var(--touch-target)]",
            variant === "section" ? "text-base font-medium text-foreground" : "text-sm font-medium text-foreground",
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {icon && <span className="pointer-events-none inline-flex shrink-0 items-center">{icon}</span>}
            <span className="min-w-0 break-words">{title}</span>
          </span>
          <ChevronDown
            className={cn(
              "pointer-events-none h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-hover:text-primary motion-reduce:transition-none",
              open && "rotate-180 text-primary",
            )}
            aria-hidden="true"
          />
        </AppButton>
      </h3>
      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-trigger`}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 pb-3.5 pt-0.5 text-sm leading-relaxed text-muted-foreground">{children}</div>
        </div>
      </div>
    </div>
  );
}
