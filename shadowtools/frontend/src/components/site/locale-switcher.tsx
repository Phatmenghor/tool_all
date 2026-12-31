"use client";

/** Locale switcher component (site area). */
import { Check, ChevronDown, Globe } from "lucide-react";
import { AppButton } from "@/components/custom";
import {
  AppDropdownMenu,
  AppDropdownMenuContent,
  AppDropdownMenuItem,
  AppDropdownMenuTrigger,
} from "@/components/custom/app-dropdown-menu";
import { useOptionalI18n } from "@/context/i18n-provider";
import { LOCALES, type Locale } from "@/i18n";
import { cn } from "@/lib/utils";

const LABEL: Record<Locale, string> = {
  en: "English",
  kh: "ខ្មែរ",
};

const SHORT_LABEL: Record<Locale, string> = {
  en: "EN",
  kh: "ខ្មែរ",
};

export interface LocaleSwitcherProps {
  current?: Locale;
  value?: Locale;
  onChange?: (locale: Locale) => void;
  variant?: "ghost" | "outline";
  showLabel?: boolean;
  /** Always labelled: the full language name, or its short code on narrow phones. */
  responsiveLabel?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function LocaleSwitcher({
  current: _current,
  value,
  onChange,
  variant = "ghost",
  showLabel = false,
  responsiveLabel = false,
  ariaLabel,
  className,
}: LocaleSwitcherProps) {
  const { locale, setLocale, t } = useOptionalI18n();
  const active = value ?? locale;
  const handleSelect = onChange ?? setLocale;

  return (
    <AppDropdownMenu>
      <AppDropdownMenuTrigger asChild>
        <AppButton
          type="button"
          variant={variant}
          aria-label={ariaLabel ?? t("language.label")}
          className={cn(
            variant === "outline"
              ? "gap-2 px-3 text-sm font-medium"
              : "gap-1.5 rounded-full px-2.5 text-muted-foreground hover:text-foreground",
            className,
          )}
        >
          <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
          {responsiveLabel ? (
            <span className="text-sm font-medium">
              <span className="sm:hidden">{SHORT_LABEL[active]}</span>
              <span className="hidden sm:inline">{LABEL[active]}</span>
            </span>
          ) : (
            <span className={showLabel ? "text-sm font-medium" : "hidden text-xs font-medium xl:inline"}>{LABEL[active]}</span>
          )}
          {(variant === "outline" || responsiveLabel) && (
            <ChevronDown className={cn("h-3.5 w-3.5 opacity-60", responsiveLabel && "hidden sm:block")} aria-hidden="true" />
          )}
        </AppButton>
      </AppDropdownMenuTrigger>
      <AppDropdownMenuContent align="end" className="w-36">
        {LOCALES.map((l) => (
          <AppDropdownMenuItem key={l} onClick={() => handleSelect(l)} className="flex min-h-11 items-center justify-between">
            <span>{LABEL[l]}</span>
            {active === l && <Check className="h-3.5 w-3.5 text-primary" />}
          </AppDropdownMenuItem>
        ))}
      </AppDropdownMenuContent>
    </AppDropdownMenu>
  );
}
