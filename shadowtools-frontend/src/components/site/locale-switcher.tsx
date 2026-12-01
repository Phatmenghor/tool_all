"use client";

import { Check, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/context/i18n-provider";
import { LOCALES, type Locale } from "@/i18n";

const LABEL: Record<Locale, string> = {
  en: "English",
  kh: "ខ្មែរ",
};

export function LocaleSwitcher({ current: _current }: { current?: Locale }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t("language.label")}
          className="gap-1.5 rounded-full px-2.5 text-muted-foreground hover:text-foreground"
        >
          <Globe className="h-4 w-4" aria-hidden="true" />
          <span className="hidden text-xs font-medium xl:inline">{LABEL[locale]}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        {LOCALES.map((l) => (
          <DropdownMenuItem
            key={l}
            onClick={() => setLocale(l)}
            className="flex items-center justify-between"
          >
            <span>{LABEL[l]}</span>
            {locale === l && <Check className="h-3.5 w-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
