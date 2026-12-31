/* DetailLocaleSwitch: compact English / Khmer switch for a detail dialog header, independent of the site language. */
"use client";

import { useState, type ReactNode } from "react";
import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { Locale } from "@/i18n";

/** The switch itself: controlled by the caller. */
export function DetailLocaleSwitch({ value, onChange }: { value: Locale; onChange: (locale: Locale) => void }) {
  const { t } = useOptionalI18n();
  return (
    <LocaleSwitcher
      value={value}
      onChange={onChange}
      variant="outline"
      responsiveLabel
      ariaLabel={t("language.label")}
      className="h-9 gap-1.5 px-2.5"
    />
  );
}

/** Local locale state for one dialog: returns [locale, switchNode]. Starts at `initial` (default: the site language). */
export function useDetailLocale(initial?: Locale): [Locale, ReactNode] {
  const { locale: site } = useOptionalI18n();
  const [locale, setLocale] = useState<Locale>(initial ?? site);
  return [locale, <DetailLocaleSwitch key="detail-locale" value={locale} onChange={setLocale} />];
}
