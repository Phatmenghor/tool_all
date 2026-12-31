"use client";

/** App timezone select component (custom area). */
import { Globe, LocateFixed } from "lucide-react";
import { useMemo, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppCombobox, type ComboboxOption } from "@/components/custom/app-combobox";
import { detectBrowserTimezone, formatCurrentTimeForOffset, getUtcOffsetOptions, getWorldTimezones } from "@/lib/timezones";

export interface AppTimezoneSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** "offset" for UTC offset strings ("UTC", "+07:00", ...), "iana" for worldwide IANA zones ("Asia/Phnom_Penh", ...). */
  mode?: "offset" | "iana";
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Shows a 1-click button inside the dropdown to pick the user's current browser timezone/offset. */
  showLocalQuickAction?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/** Reusable searchable worldwide timezone & UTC offset selector built on AppCombobox and exported via @/components/custom. */
export function AppTimezoneSelect({
  id,
  value,
  onChange,
  mode = "iana",
  placeholder,
  disabled = false,
  className,
  showLocalQuickAction = true,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: AppTimezoneSelectProps) {
  const { t } = useOptionalI18n();
  const [open, setOpen] = useState(false);

  const rawOptions = useMemo(() => (mode === "offset" ? getUtcOffsetOptions() : getWorldTimezones()), [mode]);

  // Refresh live clock hints whenever the dropdown opens (or initially mounts).
  const options = useMemo<ComboboxOption[]>(() => {
    const now = new Date();
    return rawOptions.map((o) => ({
      value: o.value,
      label: o.label,
      description: mode === "offset" ? o.hint : o.offsetLabel,
      hint: formatCurrentTimeForOffset(o.offsetMinutes, now),
      searchText: o.searchText,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `open` only refreshes the live clock hints when the list opens
  }, [rawOptions, mode, open]);

  const localTz = useMemo(() => detectBrowserTimezone(), []);
  const localTargetValue = mode === "offset" ? localTz.offset : localTz.iana;
  const localLabel = mode === "offset" ? `${localTz.offsetLabel} (${localTz.iana})` : `${localTz.iana} (${localTz.offsetLabel})`;

  const effectiveValue = (value || "").trim() || "UTC";

  const headerSlot = showLocalQuickAction ? (
    <button
      type="button"
      data-testid="timezone-use-local"
      onClick={() => {
        onChange(localTargetValue);
        setOpen(false);
      }}
      className="flex w-full items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2 text-left text-xs transition-colors hover:bg-accent"
    >
      <LocateFixed className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium text-foreground">{t("timezoneSelect.useMine")}</span>
        <span className="text-muted-foreground">{localLabel}</span>
      </span>
    </button>
  ) : undefined;

  return (
    <AppCombobox
      id={id}
      variant="field"
      clearable={false}
      open={open}
      onOpenChange={setOpen}
      options={options}
      value={effectiveValue}
      onValueChange={onChange}
      placeholder={placeholder ?? t(mode === "offset" ? "timezoneSelect.selectOffset" : "timezoneSelect.selectZone")}
      searchPlaceholder={t("timezoneSelect.search")}
      emptyText={t("timezoneSelect.empty")}
      disabled={disabled}
      className={className}
      leadingIcon={<Globe className="h-4 w-4" aria-hidden="true" />}
      headerSlot={headerSlot}
      triggerTestId="timezone-select-trigger"
      searchInputTestId="timezone-search-input"
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
    />
  );
}
