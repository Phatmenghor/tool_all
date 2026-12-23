"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppToggleButton } from "./app-toggle-button";

type AppTabsLook = "pill" | "underline" | "bar" | "tint" | "segmented" | "sheet" | "plain";

export interface AppTabItem<T extends string = string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  /** Small count shown after the label. */
  count?: number;
  disabled?: boolean;
  /** Id of this tab and of the panel it controls (for aria-controls). */
  id?: string;
  controls?: string;
  "data-testid"?: string;
  className?: string;
}

export interface AppTabsProps<T extends string = string> {
  items: readonly AppTabItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  look?: AppTabsLook;
  "aria-label"?: string;
  /** Extra classes for the tablist. */
  className?: string;
  /** Extra classes for every tab (win over the look). */
  tabClassName?: string;
  activeClassName?: string;
  inactiveClassName?: string;
  "data-testid"?: string;
}

/* Per look: list classes, shared tab classes, active and inactive tab classes. */
const LOOKS: Record<AppTabsLook, { list: string; tab: string; on: string; off: string }> = {
  pill: { list: "flex flex-wrap items-center gap-1.5", tab: "", on: "", off: "" },
  underline: {
    list: "flex shrink-0 items-center gap-0.5 border-b border-border/60 bg-muted/10 px-2",
    tab: "h-8 border-b-2 px-3 text-xs font-medium outline-none transition-colors focus-visible:bg-muted motion-reduce:transition-none",
    on: "border-primary text-primary",
    off: "border-transparent text-muted-foreground hover:text-foreground",
  },
  bar: {
    list: "flex shrink-0 border-b border-border/70 bg-muted/20",
    tab: "flex-1 border-b-2 px-3 py-2.5 text-sm font-medium outline-none transition-colors focus-visible:bg-muted motion-reduce:transition-none",
    on: "border-primary text-primary",
    off: "border-transparent text-muted-foreground",
  },
  tint: {
    list: "flex min-h-9 shrink-0 items-center gap-1 border-b border-border/60 bg-muted/20 px-2 py-1",
    tab: "rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-40 motion-reduce:transition-none",
    on: "bg-primary/10 text-primary",
    off: "text-muted-foreground hover:text-foreground",
  },
  segmented: {
    list: "inline-flex rounded-lg bg-zinc-900 p-0.5 text-xs",
    tab: "rounded-md px-3 py-1.5 font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-300",
    on: "bg-violet-500 text-white",
    off: "text-zinc-400 hover:text-zinc-100",
  },
  sheet: {
    list: "flex items-end gap-0.5 overflow-x-auto border-t border-[#d4d4d4] bg-[#f3f3f3] px-2 pt-1",
    tab: "shrink-0 rounded-t-md px-3 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#107c41]",
    on: "border-b-2 border-[#107c41] bg-white font-semibold text-[#107c41] shadow-sm",
    off: "text-[#444] hover:bg-[#e6e6e6]",
  },
  plain: {
    list: "flex gap-1",
    tab: "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60",
    on: "",
    off: "",
  },
};

/* One accessible tablist: ARIA tab roles, roving focus, Left/Right/Home/End keys. Controlled by value. */
export function AppTabs<T extends string = string>({
  items,
  value,
  onValueChange,
  look = "pill",
  className,
  tabClassName,
  activeClassName,
  inactiveClassName,
  ...aria
}: AppTabsProps<T>) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const style = LOOKS[look];
  const enabled = items.filter((i) => !i.disabled);
  const focusable = enabled.some((i) => i.value === value) ? value : enabled[0]?.value;

  /* Keep the active tab visible when the list scrolls sideways. */
  React.useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value]);

  /* Move selection (and focus) to the neighbouring enabled tab. */
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const at = enabled.findIndex((i) => i.value === value);
    let next = -1;
    if (e.key === "ArrowRight") next = (at + 1) % enabled.length;
    else if (e.key === "ArrowLeft") next = (at - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    if (next < 0 || enabled.length === 0) return;
    e.preventDefault();
    const target = enabled[next];
    onValueChange(target.value);
    const tabs = listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]:not(:disabled)');
    tabs?.[next]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={aria["aria-label"]}
      data-testid={aria["data-testid"]}
      onKeyDown={onKeyDown}
      className={cn(style.list, className)}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <AppToggleButton
            key={item.value}
            type="button"
            role="tab"
            look={look === "pill" ? "pill" : "plain"}
            active={active}
            disabled={item.disabled}
            id={item.id}
            aria-controls={item.controls}
            tabIndex={item.value === focusable ? 0 : -1}
            data-testid={item["data-testid"]}
            onClick={() => onValueChange(item.value)}
            className={cn(
              style.tab,
              active ? style.on : style.off,
              look !== "pill" && "inline-flex items-center gap-1.5",
              tabClassName,
              active ? activeClassName : inactiveClassName,
              item.className,
            )}
          >
            {item.icon}
            {item.label}
            {item.count !== undefined && <span className="tabular-nums opacity-70">{item.count}</span>}
          </AppToggleButton>
        );
      })}
    </div>
  );
}
