"use client";

/** App remote multi select: a multi select whose options are searched and paged on the server. */
import { useOptionalI18n } from "@/context/i18n-provider";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { AppButton } from "./app-button";
import { useLatest } from "@/hooks/use-latest";
import { useRemoteOptions, type LoadRemoteOptions } from "./use-remote-options";

export interface AppRemoteMultiSelectProps {
  id?: string;
  /** Loads one page of options; `hasMore` says whether another page exists. */
  loadOptions: LoadRemoteOptions;
  value: string[];
  onChange: (next: string[]) => void;
  /** Names for ticked values whose page is not loaded yet. */
  initialLabels?: Record<string, string>;
  pageSize?: number;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Text next to the retry button when a page fails to load. */
  errorText?: string;
  /** Clears the choice (shown as a link in the list header). */
  allLabel?: string;
  /** Word after the count when many are chosen ("3 selected"). */
  selectedLabel?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}

const SHOWN_NAMES = 2;
const DEFAULT_PAGE_SIZE = 20;

export function AppRemoteMultiSelect({
  id,
  loadOptions,
  value,
  onChange,
  initialLabels,
  pageSize = DEFAULT_PAGE_SIZE,
  placeholder: placeholderProp,
  searchPlaceholder: searchPlaceholderProp,
  emptyText: emptyTextProp,
  errorText,
  allLabel = "All",
  selectedLabel = "selected",
  disabled = false,
  className,
  ...aria
}: AppRemoteMultiSelectProps) {
  const { t } = useOptionalI18n();
  const placeholder = placeholderProp ?? t("sharedUi.choose");
  const searchPlaceholder = searchPlaceholderProp ?? t("sharedUi.search");
  const emptyText = emptyTextProp ?? t("sharedUi.nothingFound");
  const [open, setOpen] = useState(false);
  const { labels, reset, query, setQuery, items, hasMore, loading, error, loadMore, retry } = useRemoteOptions(
    loadOptions,
    open,
    pageSize,
    initialLabels,
  );
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const on = new Set(value);

  const loadMoreRef = useLatest(loadMore);
  useEffect(() => {
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadMoreRef.current(), { root: list });
    io.observe(sentinel);
    return () => io.disconnect();
  }, [sentinel, list, items.length, loadMoreRef]);

  const toggle = (v: string) => onChange(on.has(v) ? value.filter((x) => x !== v) : [...value, v]);
  const nameOf = (v: string) => labels[v] ?? initialLabels?.[v] ?? v;
  const summary =
    value.length === 0 ? null : value.length <= SHOWN_NAMES ? value.map(nameOf).join(", ") : `${value.length} ${selectedLabel}`;
  const loaded = new Set(items.map((o) => o.value));
  const pinned = query.trim() ? [] : value.filter((v) => !loaded.has(v)).map((v) => ({ value: v, label: nameOf(v) }));
  const rows = [...pinned.map((o) => ({ ...o, description: undefined as string | undefined })), ...items];

  const moveFocus = (e: KeyboardEvent, from: "input" | "option") => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const opts = Array.from(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    const at = from === "input" ? -1 : opts.indexOf(document.activeElement as HTMLElement);
    const next = at + (e.key === "ArrowDown" ? 1 : -1);
    e.preventDefault();
    if (next < 0) inputRef.current?.focus();
    else opts[Math.min(next, opts.length - 1)]?.focus();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          // eslint-disable-next-line jsx-a11y/role-has-required-aria-props -- Radix PopoverTrigger adds aria-controls at runtime
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={aria["aria-label"]}
          data-testid={aria["data-testid"]}
          disabled={disabled}
          className={cn(
            "ui-field group flex h-[var(--control-md)] w-full cursor-pointer select-none items-center justify-between gap-2 rounded-xl px-3 py-1 text-left text-sm text-foreground coarse:min-h-[var(--touch-target)]",
            "hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className={cn("min-w-0 flex-1 truncate", summary ? "font-medium" : "text-muted-foreground")}>{summary ?? placeholder}</span>
          <ChevronDown
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[var(--radix-popover-trigger-width)] min-w-64 p-2 shadow-lg">
        <div className="flex items-center gap-2 pb-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              ref={inputRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => moveFocus(e, "input")}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="ui-field h-[var(--control-md)] w-full rounded-full bg-muted pl-8 pr-3 text-xs coarse:min-h-[var(--touch-target)]"
            />
          </div>
          <AppButton
            type="button"
            variant="link"
            size="sm"
            className="h-auto shrink-0 p-0 text-xs"
            disabled={value.length === 0}
            onClick={() => onChange([])}
          >
            {allLabel}
          </AppButton>
        </div>
        <div
          ref={setList}
          role="listbox"
          aria-multiselectable="true"
          aria-busy={loading}
          onKeyDown={(e) => moveFocus(e, "option")}
          className="max-h-64 space-y-0.5 overflow-y-auto pr-0.5"
        >
          {rows.map((o) => {
            const active = on.has(o.value);
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={active}
                tabIndex={-1}
                onClick={() => toggle(o.value)}
                className="flex min-h-[var(--control-md)] w-full items-center gap-2.5 rounded-lg px-2.5 py-1 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring coarse:min-h-[var(--touch-target)] motion-reduce:transition-none"
              >
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded border",
                    active ? "border-primary bg-primary text-primary-foreground" : "border-input bg-transparent",
                  )}
                >
                  {active && <Check className="size-3" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block break-words", active ? "font-medium text-foreground" : "text-foreground/85")}>{o.label}</span>
                  {o.description && <span className="block break-words text-xs text-muted-foreground">{o.description}</span>}
                </span>
              </button>
            );
          })}
          {loading && (
            <p role="status" className="py-3 text-center text-xs text-muted-foreground">
              {t("sharedUi.loading")}…
            </p>
          )}
          {error && (
            <div role="alert" className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
              {errorText && <span>{errorText}</span>}
              <AppButton type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={retry}>
                {t("common.retry")}
              </AppButton>
            </div>
          )}
          {!loading && !error && rows.length === 0 && <p className="py-5 text-center text-xs text-muted-foreground">{emptyText}</p>}
          {hasMore && !error && <div ref={setSentinel} aria-hidden className="h-px" />}
        </div>
      </PopoverContent>
    </Popover>
  );
}
