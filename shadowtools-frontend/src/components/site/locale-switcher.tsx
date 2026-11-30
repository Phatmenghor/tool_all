"use client";

import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { LOCALE_COOKIE, LOCALES, Locale } from "@/i18n";

const LABEL: Record<Locale, string> = { en: "English", kh: "ខ្មែរ" };

export function LocaleSwitcher({ current }: { current: Locale }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-1 text-sm text-muted-foreground">
      <Globe className="h-4 w-4" aria-hidden="true" />
      <span className="sr-only">Language</span>
      <select
        value={current}
        onChange={(e) => {
          document.cookie = `${LOCALE_COOKIE}=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
          router.refresh();
        }}
        className="rounded border-0 bg-transparent py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l}>
            {LABEL[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
