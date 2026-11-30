import en from "./messages/en.json";
import kh from "./messages/kh.json";

export const LOCALES = ["en", "kh"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "NEXT_LOCALE";

type Messages = typeof en;
const BUNDLES: Record<Locale, Messages> = { en, kh };

export function isLocale(v: string | undefined | null): v is Locale {
  return !!v && (LOCALES as readonly string[]).includes(v);
}

/** Dot-path lookup with English fallback, so a missing translation never renders a raw key. */
export function translator(locale: Locale) {
  return (key: string): string => {
    const get = (m: unknown) => key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), m);
    const v = get(BUNDLES[locale]) ?? get(BUNDLES.en);
    return typeof v === "string" ? v : key;
  };
}
