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
  ref?: React.Ref<HTMLButtonElement>;
  "data-testid"?: string;
  className?: string;
}

export interface AppTabsProps<T extends string = string> {
  items: readonly AppTabItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  look?: AppTabsLook;
  /** Shared ID prefix for tabs and their AppTabPanels. */
  panelIdPrefix?: string;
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
  pill: { list: "flex flex-wrap items-center gap-1.5", tab: "focus-visible:ring-2 focus-visible:ring-ring", on: "", off: "" },
  underline: {
    list: "flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border/60 bg-muted/10 px-2",
    tab: "shrink-0 whitespace-nowrap border-b-2 px-3 text-xs font-medium transition-colors focus-visible:bg-muted motion-reduce:transition-none",
    on: "border-primary text-primary",
    off: "border-transparent text-muted-foreground hover:text-foreground",
  },
  bar: {
    list: "flex shrink-0 border-b border-border/70 bg-muted/20",
    tab: "flex-1 border-b-2 px-3 text-sm font-medium transition-colors focus-visible:bg-muted motion-reduce:transition-none",
    on: "border-primary text-primary",
    off: "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
  },
  tint: {
    list: "flex shrink-0 items-center gap-1 border-b border-border/60 bg-muted/20 px-2 py-1",
    tab: "rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    on: "bg-primary/10 text-primary",
    off: "text-muted-foreground hover:text-foreground",
  },
  segmented: {
    list: "inline-flex items-center rounded-control bg-muted p-1 text-sm",
    tab: "h-9 rounded-menu-item px-3.5 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    on: "bg-card text-foreground shadow-sm",
    off: "text-muted-foreground hover:text-foreground",
  },
  sheet: {
    list: "flex items-end gap-0.5 overflow-x-auto border-t border-border bg-muted px-2 pt-1",
    tab: "shrink-0 rounded-t-md px-3 py-1 text-xs focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    on: "border-b-2 border-success bg-card font-medium text-success shadow-sm",
    off: "text-muted-foreground hover:bg-accent hover:text-foreground",
  },
  plain: {
    list: "flex gap-1",
    tab: "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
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
  panelIdPrefix,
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

  /* Keep the active tab visible when the list scrolls sideways. Only the list moves: scrollIntoView
     would also scroll the page down to tabs that sit below the fold. */
  React.useEffect(() => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!list || !el) return;
    const box = list.getBoundingClientRect();
    const tab = el.getBoundingClientRect();
    if (tab.left < box.left) list.scrollLeft -= box.left - tab.left;
    else if (tab.right > box.right) list.scrollLeft += tab.right - box.right;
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
            ref={item.ref}
            type="button"
            role="tab"
            look={look === "pill" ? "pill" : "plain"}
            active={active}
            disabled={item.disabled}
            id={panelIdPrefix ? tabId(panelIdPrefix, item.value) : item.id}
            aria-controls={panelIdPrefix ? panelId(panelIdPrefix, item.value) : item.controls}
            tabIndex={item.value === focusable ? 0 : -1}
            data-testid={item["data-testid"]}
            onClick={() => onValueChange(item.value)}
            className={cn(
              "inline-flex h-[var(--control-md)] items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-40 coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]",
              style.tab,
              active ? style.on : style.off,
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

const tabId = (prefix: string, value: string) => `${prefix}-tab-${value}`;
const panelId = (prefix: string, value: string) => `${prefix}-panel-${value}`;

interface AppTabPanelsProps {
  idPrefix: string;
  values: readonly string[];
  activeValue: string;
  className?: string;
  children: React.ReactNode;
}

/** Links each tab to a panel and mounts content only for the active view. */
export function AppTabPanels({ idPrefix, values, activeValue, className, children }: AppTabPanelsProps) {
  return values.map((value) => {
    const active = value === activeValue;
    return (
      <div
        key={value}
        role="tabpanel"
        id={panelId(idPrefix, value)}
        aria-labelledby={tabId(idPrefix, value)}
        hidden={!active}
        tabIndex={active ? 0 : undefined}
        className={active ? className : undefined}
      >
        {active ? children : null}
      </div>
    );
  });
}
