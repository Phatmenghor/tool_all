/* AppCombobox: fully custom searchable select. Works with a fixed list OR with the server:
 * pass `onSearchChange` and the list is whatever the API returned for the typed text (nothing is filtered in the browser). */
"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  icon?: ReactNode;
  hint?: string;
  disabled?: boolean;
}

export interface AppComboboxProps {
  options: ComboboxOption[];
  value?: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  /** Server-side search: called (debounced) with the typed text; the parent loads new options from the API. */
  onSearchChange?: (query: string) => void;
  loading?: boolean;
  /** Shows a "clear" option that sets the value to "" (e.g. "All categories"). */
  clearLabel?: string;
  leadingIcon?: ReactNode;
}

export function AppCombobox({
  options,
  value,
  onValueChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "Nothing found",
  disabled = false,
  className,
  onSearchChange,
  loading = false,
  clearLabel,
  leadingIcon,
}: AppComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  // remote mode: tell the parent what was typed (debounced) so it can call the API
  useEffect(() => {
    if (!onSearchChange) return;
    const t = setTimeout(() => onSearchChange(query.trim()), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const selected = options.find((o) => o.value === value);
  const visible = useMemo(() => {
    if (onSearchChange) return options; // the API already searched
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)) : options;
  }, [options, query, onSearchChange]);

  const pick = (v: string) => {
    onValueChange(v);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "flex h-11 w-full items-center gap-2.5 rounded-full bg-card px-4 text-left text-sm ring-1 ring-border/70 transition",
            "hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50",
            open && "ring-2 ring-primary",
            className
          )}
        >
          {leadingIcon && <span className="shrink-0 text-muted-foreground">{leadingIcon}</span>}
          <span className={cn("flex-1 truncate", !selected && "text-muted-foreground")}>{selected ? selected.label : placeholder}</span>
          {value ? (
            <span
              role="button"
              aria-label="Clear"
              onClick={(e) => { e.stopPropagation(); pick(""); }}
              className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent"
            >
              <X className="h-3 w-3" />
            </span>
          ) : (
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" sideOffset={8} className="w-[var(--radix-popover-trigger-width)] min-w-64 rounded-3xl p-2 shadow-xl">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-10 w-full rounded-full bg-muted/70 pl-9 pr-9 text-sm outline-none placeholder:text-muted-foreground focus:bg-muted"
          />
          {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>

        <div role="listbox" className="mt-2 max-h-64 space-y-0.5 overflow-y-auto">
          {clearLabel && !query && (
            <button type="button" onClick={() => pick("")} className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent", !value && "bg-primary/10 font-semibold text-primary")}>
              <span className="flex-1 truncate">{clearLabel}</span>
              {!value && <Check className="h-4 w-4 shrink-0" />}
            </button>
          )}
          {visible.length === 0 && !loading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
          ) : (
            visible.map((o) => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={value === o.value}
                disabled={o.disabled}
                onClick={() => pick(o.value)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50",
                  value === o.value && "bg-primary/10 font-semibold text-primary"
                )}
              >
                {o.icon}
                <span className="flex-1 truncate">{o.label}</span>
                {o.hint && <span className="text-xs tabular-nums text-muted-foreground">{o.hint}</span>}
                {value === o.value && <Check className="h-4 w-4 shrink-0" />}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
