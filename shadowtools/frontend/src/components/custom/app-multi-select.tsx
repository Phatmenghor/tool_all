"use client";

/** App multi select component (custom area). */
import { useOptionalI18n } from "@/context/i18n-provider";
import { useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { AppButton } from "./app-button";

interface AppMultiSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface AppMultiSelectProps {
  id?: string;
  options: AppMultiSelectOption[];
  /** Values that are ticked. */
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allLabel?: string;
  noneLabel?: string;
  /** Word after the count when many are chosen ("3 selected"). */
  selectedLabel?: string;
  /** Search box in the list (default: when there are more than 8 options). */
  searchable?: boolean;
  disabled?: boolean;
  /** Each option gets the id `${optionIdPrefix}${value}` while the list is open. */
  optionIdPrefix?: string;
  className?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}

/** Up to this many choices are named in the box; more are summed up as "N selected". */
const SHOWN_NAMES = 2;

/* Dropdown for picking several things: a field-style trigger that sums up the choice, and a list of ticks with All / None. */
export function AppMultiSelect({
  id,
  options,
  value,
  onChange,
  placeholder: placeholderProp,
  searchPlaceholder: searchPlaceholderProp,
  emptyText: emptyTextProp,
  allLabel = "All",
  noneLabel = "None",
  selectedLabel = "selected",
  searchable,
  disabled = false,
  optionIdPrefix,
  className,
  ...aria
}: AppMultiSelectProps) {
  const { t } = useOptionalI18n();
  const placeholder = placeholderProp ?? t("sharedUi.choose");
  const searchPlaceholder = searchPlaceholderProp ?? t("sharedUi.search");
  const emptyText = emptyTextProp ?? t("sharedUi.nothingFound");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const on = new Set(value);
  const showSearch = searchable ?? options.length > 8;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.label} ${o.description ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const toggle = (v: string) => onChange(options.map((o) => o.value).filter((x) => (x === v ? !on.has(x) : on.has(x))));
  const chosen = options.filter((o) => on.has(o.value));
  const summary =
    chosen.length === 0 ? null : chosen.length <= SHOWN_NAMES ? chosen.map((o) => o.label).join(", ") : `${chosen.length} ${selectedLabel}`;

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery("");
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
            "ui-field group flex h-[var(--control-md)] w-full rounded-xl cursor-pointer select-none items-center justify-between gap-2 px-3 py-1 text-left text-sm text-foreground coarse:min-h-[var(--touch-target)]",
            "hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className={cn("min-w-0 flex-1 truncate", summary ? "font-medium" : "text-muted-foreground")}>{summary ?? placeholder}</span>
          <span className="flex shrink-0 items-center">
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[var(--radix-popover-trigger-width)] min-w-64 p-2 shadow-lg">
        <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5 text-xs">
          <span />
          <span className="flex items-center gap-3">
            <AppButton
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs"
              onClick={() => onChange(options.filter((o) => !o.disabled || on.has(o.value)).map((o) => o.value))}
            >
              {allLabel}
            </AppButton>
            <AppButton
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs text-muted-foreground"
              onClick={() => onChange(options.filter((o) => o.disabled && on.has(o.value)).map((o) => o.value))}
            >
              {noneLabel}
            </AppButton>
          </span>
        </div>
        {showSearch && (
          <div className="relative mb-1.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="ui-field h-[var(--control-md)] w-full rounded-full bg-muted pl-8 pr-3 text-xs coarse:min-h-[var(--touch-target)]"
            />
          </div>
        )}
        <div role="listbox" aria-multiselectable="true" className="max-h-64 space-y-0.5 overflow-y-auto pr-0.5">
          {visible.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">{emptyText}</p>
          ) : (
            visible.map((o) => {
              const active = on.has(o.value);
              return (
                <button
                  key={o.value}
                  id={optionIdPrefix ? `${optionIdPrefix}${o.value}` : undefined}
                  type="button"
                  role="option"
                  aria-selected={active}
                  disabled={o.disabled}
                  onClick={() => toggle(o.value)}
                  className="flex min-h-[var(--control-md)] w-full items-center gap-2.5 rounded-lg px-2.5 py-1 text-left text-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 coarse:min-h-[var(--touch-target)]"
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
                    <span className={cn("block truncate", active ? "font-medium text-foreground" : "text-foreground/85")}>{o.label}</span>
                    {o.description && <span className="block truncate text-xs text-muted-foreground">{o.description}</span>}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
