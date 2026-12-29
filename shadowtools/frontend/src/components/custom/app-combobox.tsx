/* AppCombobox: fully custom searchable select. Works with a fixed list OR with the server:
 * pass `onSearchChange` and the list is whatever the API returned for the typed text (nothing is filtered in the browser). */
"use client";

import { useOptionalI18n } from "@/context/i18n-provider";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  searchText?: string;
  icon?: ReactNode;
  hint?: string;
  disabled?: boolean;
}

export interface AppComboboxProps {
  id?: string;
  options: ComboboxOption[];
  value?: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  /** Visual variant: "pill" (default rounded search bar) or "field" (matches form SelectTrigger/Input). */
  variant?: "pill" | "field";
  /** Whether a non-empty value shows an inline Clear (X) icon instead of ChevronDown. Defaults to true. */
  clearable?: boolean;
  /** Optional content shown above the listbox when search query is empty (e.g. quick local action). */
  headerSlot?: ReactNode;
  /** Controlled open state (optional). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerTestId?: string;
  searchInputTestId?: string;
  /** Server-side search: called (debounced) with the typed text; the parent loads new options from the API. */
  onSearchChange?: (query: string) => void;
  loading?: boolean;
  /** Shows a "clear" option that sets the value to "" (e.g. "All categories"). */
  clearLabel?: string;
  leadingIcon?: ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

export function AppCombobox({
  id,
  options,
  value,
  onValueChange,
  placeholder: placeholderProp,
  searchPlaceholder: searchPlaceholderProp,
  emptyText: emptyTextProp,
  disabled = false,
  className,
  variant = "pill",
  clearable = true,
  headerSlot,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  triggerTestId,
  searchInputTestId,
  onSearchChange,
  loading = false,
  clearLabel,
  leadingIcon,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: AppComboboxProps) {
  const { t } = useOptionalI18n();
  const placeholder = placeholderProp ?? t("sharedUi.select");
  const searchPlaceholder = searchPlaceholderProp ?? t("sharedUi.search");
  const emptyText = emptyTextProp ?? t("sharedUi.nothingFound");
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [query, setQuery] = useState("");

  const isOpen = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    controlledOnOpenChange?.(next);
    if (!next) setQuery("");
  };

  // remote mode: tell the parent what was typed (debounced) so it can call the API
  useEffect(() => {
    if (!onSearchChange) return;
    const t = setTimeout(() => onSearchChange(query.trim()), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const normValue = (value ?? "").trim().toLowerCase();
  const selected = options.find((o) => o.value.toLowerCase() === normValue);
  const visible = useMemo(() => {
    if (onSearchChange) return options; // the API already searched
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const terms = q.split(/\s+/).filter(Boolean);
    return options.filter((o) => {
      const haystack = (o.searchText ?? `${o.label} ${o.value} ${o.description ?? ""} ${o.hint ?? ""}`).toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  }, [options, query, onSearchChange]);

  const pick = (v: string) => {
    onValueChange(v);
    setOpen(false);
  };

  const isField = variant === "field";

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          // eslint-disable-next-line jsx-a11y/role-has-required-aria-props -- Radix PopoverTrigger adds aria-controls at runtime
          role="combobox"
          aria-expanded={isOpen}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          disabled={disabled}
          data-testid={triggerTestId}
          className={cn(
            isField
              ? cn(
                  "ui-field group flex h-[var(--control-md)] w-full cursor-pointer select-none items-center justify-between gap-2 whitespace-nowrap px-3 py-1 text-left text-sm text-foreground coarse:min-h-[var(--touch-target)]",
                  "hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
                  ariaInvalid && "border-destructive",
                )
              : cn(
                  "flex h-[var(--control-lg)] w-full items-center gap-2.5 rounded-full border border-input bg-card px-4 text-left text-sm transition-colors",
                  "hover:bg-muted disabled:opacity-50",
                  isOpen && "ring-2 ring-primary",
                ),
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {leadingIcon && <span className="shrink-0 text-muted-foreground">{leadingIcon}</span>}
            {selected ? (
              <span className="flex min-w-0 flex-1 items-baseline gap-2">
                <span className="truncate font-medium">{selected.label}</span>
                {isField && selected.description && (
                  <span className="hidden truncate text-xs text-muted-foreground sm:inline">{selected.description}</span>
                )}
              </span>
            ) : value ? (
              <span className="truncate font-medium">{value}</span>
            ) : (
              <span className="truncate text-muted-foreground">{placeholder}</span>
            )}
          </span>
          {clearable && value ? (
            <span
              role="button"
              aria-label={t("sharedUi.clear")}
              onClick={(e) => {
                e.stopPropagation();
                pick("");
              }}
              className="flex h-[var(--control-sm)] w-[var(--control-sm)] shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
            >
              <X className="h-3 w-3" />
            </span>
          ) : (
            <ChevronDown
              className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")}
              aria-hidden="true"
            />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={isField ? 6 : 8}
        className={cn(
          "w-[var(--radix-popover-trigger-width)] shadow-xl",
          isField ? "min-w-72 rounded-2xl p-2" : "min-w-64 rounded-3xl p-2",
        )}
      >
        <div className="relative">
          <Search
            className={cn(
              "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground",
              isField ? "h-3.5 w-3.5" : "h-4 w-4",
            )}
            aria-hidden="true"
          />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid={searchInputTestId}
            placeholder={searchPlaceholder}
            className={cn(
              "ui-field h-[var(--control-md)] w-full bg-muted coarse:min-h-[var(--touch-target)]",
              isField ? "pl-8 pr-8 text-xs" : "rounded-full pl-9 pr-9 text-sm",
            )}
          />
          {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>

        {headerSlot && !query.trim() && <div className="mt-1.5">{headerSlot}</div>}

        <div role="listbox" className={cn("max-h-64 space-y-0.5 overflow-y-auto", isField ? "mt-1.5 pr-0.5" : "mt-2")}>
          {clearLabel && !query && (
            <button
              type="button"
              onClick={() => pick("")}
              className={cn(
                "flex w-full items-center gap-3 text-left transition-colors hover:bg-accent",
                isField ? "rounded-xl px-2.5 py-2 text-xs" : "rounded-2xl px-3 py-2.5 text-sm",
                !value && "bg-primary/10 font-medium text-primary",
              )}
            >
              <span className="flex-1 truncate">{clearLabel}</span>
              {!value && <Check className="h-4 w-4 shrink-0" />}
            </button>
          )}
          {visible.length === 0 && !loading ? (
            <p className={cn("py-6 text-center text-muted-foreground", isField ? "text-xs" : "text-sm")}>{emptyText}</p>
          ) : (
            visible.map((o) => {
              const active = o.value.toLowerCase() === normValue;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  disabled={o.disabled}
                  onClick={() => pick(o.value)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 text-left transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
                    isField ? "rounded-xl px-2.5 py-2 text-xs" : "rounded-2xl px-3 py-2.5 text-sm",
                    active && "bg-primary/10 font-medium text-primary",
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {o.icon}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-foreground">{o.label}</div>
                      {o.description && <div className="truncate text-xs font-normal text-muted-foreground">{o.description}</div>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {o.hint && <span className="font-mono text-xs tabular-nums text-muted-foreground">{o.hint}</span>}
                    {active && <Check className={cn("shrink-0 text-primary", isField ? "h-3.5 w-3.5" : "h-4 w-4")} aria-hidden="true" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
