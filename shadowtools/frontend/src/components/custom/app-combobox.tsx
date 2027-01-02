/* AppCombobox: fully custom searchable select. Works with a fixed list OR with the server (nothing is filtered in the browser):
 * pass `loadOptions` for a searched, paged list that loads more as it is scrolled, or `onSearchChange` when the parent owns the list. */
"use client";

import { useOptionalI18n } from "@/context/i18n-provider";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { AppButton } from "./app-button";
import { useLatest } from "@/hooks/use-latest";
import { useOptionList } from "./use-option-list";
import { useRemoteOptions, type LoadRemoteOptions } from "./use-remote-options";

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  searchText?: string;
  /** @deprecated Options are text only; this is not rendered. */
  icon?: ReactNode;
  hint?: string;
  /** Real number of items behind the option, shown on the right in the current language. */
  count?: number;
  disabled?: boolean;
}

export interface AppComboboxProps {
  id?: string;
  /** The list; not used with `loadOptions`. */
  options?: ComboboxOption[];
  value?: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  /** Kept for existing callers; both values use the same field geometry. */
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
  /** Paged server list: one page per call; replaces `options`, `onSearchChange` and `loading`. */
  loadOptions?: LoadRemoteOptions;
  pageSize?: number;
  /** Name of the current value while no loaded page lists it. */
  valueLabel?: string;
  /** Shows a "clear" option that sets the value to "" (e.g. "All categories"). */
  clearLabel?: string;
  /** Right-hand text of the clear option, e.g. the total count. */
  clearHint?: string;
  leadingIcon?: ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const SEARCH_THRESHOLD = 8;
const DEFAULT_PAGE_SIZE = 20;
const NO_OPTIONS: ComboboxOption[] = [];
const noPages: LoadRemoteOptions = async () => ({ options: [], hasMore: false });
const OPTION_ROW =
  "flex min-h-11 menu-item-h w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50";

export function AppCombobox({
  id,
  options: optionsProp = NO_OPTIONS,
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
  loading: loadingProp = false,
  loadOptions,
  pageSize = DEFAULT_PAGE_SIZE,
  valueLabel,
  clearLabel,
  clearHint,
  leadingIcon,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: AppComboboxProps) {
  const { t, locale } = useOptionalI18n();
  const placeholder = placeholderProp ?? t("sharedUi.select");
  const searchPlaceholder = searchPlaceholderProp ?? t("sharedUi.search");
  const emptyText = emptyTextProp ?? t("sharedUi.nothingFound");
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [query, setQuery] = useState("");

  const isOpen = controlledOpen ?? uncontrolledOpen;
  const paged = Boolean(loadOptions);
  const pages = useRemoteOptions(loadOptions ?? noPages, paged && isOpen, pageSize);
  const loading = paged ? pages.loading : loadingProp;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    controlledOnOpenChange?.(next);
    if (!next) {
      setQuery("");
      if (paged) pages.reset();
    }
  };

  // remote mode: tell the parent what was typed (debounced) so it can call the API
  const searchRef = useLatest(onSearchChange);
  const remote = Boolean(onSearchChange);
  useEffect(() => {
    if (!remote) return;
    const t = setTimeout(() => searchRef.current?.(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query, remote, searchRef]);

  const normValue = (value ?? "").trim().toLowerCase();
  let options = optionsProp;
  if (paged) {
    const items: ComboboxOption[] = pages.items;
    const listed = items.find((o) => o.value.toLowerCase() === normValue);
    const current = value ? (listed ?? { value, label: pages.labels[value] ?? valueLabel ?? value }) : undefined;
    // without a search the chosen option leads the list, whichever page it lives on
    options = current && !query.trim() ? [current, ...items.filter((o) => o !== listed)] : items;
  }
  const selected =
    options.find((o) => o.value.toLowerCase() === normValue) ??
    (paged && value ? { value, label: pages.labels[value] ?? valueLabel ?? value, description: undefined } : undefined);
  const visible = useMemo(() => {
    if (paged || onSearchChange) return options; // the API already searched
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const terms = q.split(/\s+/).filter(Boolean);
    return options.filter((o) => {
      const haystack = (o.searchText ?? `${o.label} ${o.value} ${o.description ?? ""} ${o.hint ?? ""}`).toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  }, [options, query, paged, onSearchChange]);

  const pick = (v: string) => {
    onValueChange(v);
    setOpen(false);
  };

  // the search box only for long lists; it stays once shown, so a short server answer does not remove it mid-typing
  const [wasLong, setWasLong] = useState(false);
  if (!wasLong && options.length > SEARCH_THRESHOLD) setWasLong(true);
  const showSearch = paged || wasLong || options.length > SEARCH_THRESHOLD || query !== "";

  const isField = variant === "field";
  const numbers = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US");

  const { setList, setSentinel } = useOptionList(pages.loadMore, pages.items.length);
  const content = useRef<HTMLDivElement>(null);
  const rows = () => Array.from(content.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not(:disabled)') ?? []);
  const focusStart = () => {
    const list = rows();
    const target =
      content.current?.querySelector<HTMLElement>("input") ?? list.find((el) => el.getAttribute("aria-selected") === "true") ?? list[0];
    target?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const inSearch = e.target instanceof HTMLInputElement;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) || (inSearch && e.key !== "ArrowDown")) return;
    const list = rows();
    if (!list.length) return;
    e.preventDefault();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : e.key === "ArrowDown" ? at + 1 : at - 1;
    list[(to + list.length) % list.length].focus();
  };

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
          title={selected?.label}
          className={cn(
            "ui-field group flex h-[var(--control-md)] w-full cursor-pointer select-none items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-1 text-left text-sm text-foreground coarse:min-h-[var(--touch-target)]",
            "hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
            ariaInvalid && "border-destructive",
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
        ref={content}
        align="start"
        sideOffset={6}
        collisionPadding={8}
        onKeyDown={onKeyDown}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          focusStart();
        }}
        className={cn(
          "w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1rem)] rounded-[var(--r-menu)] p-2 shadow-lg",
          isField ? "min-w-72" : "min-w-64",
        )}
      >
        {showSearch && (
          <div className="relative mb-1.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (paged) pages.setQuery(e.target.value);
              }}
              data-testid={searchInputTestId}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="ui-field h-[var(--control-md)] w-full rounded-xl bg-muted pl-9 pr-9 text-sm coarse:min-h-[var(--touch-target)]"
            />
            {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
          </div>
        )}

        {headerSlot && !query.trim() && <div className="mb-1.5">{headerSlot}</div>}

        <div
          ref={setList}
          role="listbox"
          aria-busy={loading}
          aria-label={ariaLabel ?? placeholder}
          className="max-h-[min(20rem,calc(var(--radix-popover-content-available-height,24rem)-5rem))] space-y-0.5 overflow-y-auto overscroll-contain"
        >
          {clearLabel && !query && (
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => pick("")}
              className={cn(OPTION_ROW, !value && "bg-selected font-semibold text-selected-foreground")}
            >
              <span className="min-w-0 flex-1 break-words">{clearLabel}</span>
              {clearHint && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{clearHint}</span>}
              {!value && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
            </button>
          )}
          {visible.length === 0 && loading && !showSearch && !paged && (
            <Loader2 className="mx-auto my-4 h-4 w-4 animate-spin text-muted-foreground" />
          )}
          {visible.length === 0 && paged && pages.error ? null : visible.length === 0 && !loading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
          ) : (
            visible.map((o) => {
              const active = o.value.toLowerCase() === normValue;
              const right = o.hint ?? (o.count === undefined ? undefined : numbers.format(o.count));
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  disabled={o.disabled}
                  title={o.label}
                  onClick={() => pick(o.value)}
                  className={cn(OPTION_ROW, active && "bg-selected font-semibold text-selected-foreground")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 break-words">{o.label}</span>
                    {o.description && <span className="block truncate text-xs font-normal text-muted-foreground">{o.description}</span>}
                  </span>
                  {right && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{right}</span>}
                  {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </button>
              );
            })
          )}
          {paged && loading && (
            <p role="status" className="py-3 text-center text-xs text-muted-foreground">
              {t("sharedUi.loading")}…
            </p>
          )}
          {paged && pages.error && (
            <div role="alert" className="flex items-center justify-center py-3">
              <AppButton type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={pages.retry}>
                {t("common.retry")}
              </AppButton>
            </div>
          )}
          {paged && pages.hasMore && !pages.error && <div ref={setSentinel} aria-hidden="true" className="h-px" />}
        </div>
      </PopoverContent>
    </Popover>
  );
}
