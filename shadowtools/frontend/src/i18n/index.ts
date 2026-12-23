/** Barrel file: one import point for i18n. */
import en from "./messages/en.json";
import kh from "./messages/kh.json";
import { partsEn, partsKh } from "./messages/parts";

export const LOCALES = ["en", "kh"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "NEXT_LOCALE";
export const LOCALE_STORAGE_KEY = "shadowtools-locale";

export type Messages = typeof en;

type Tree = { [key: string]: unknown };

/** Deep-merge translation trees; later parts add keys and never replace existing ones. */
function mergeTrees(base: Tree, parts: Tree[]): Tree {
  const out: Tree = { ...base };
  for (const part of parts) {
    for (const [k, v] of Object.entries(part)) {
      const cur = out[k];
      if (cur && v && typeof cur === "object" && typeof v === "object") out[k] = mergeTrees(cur as Tree, [v as Tree]);
      else if (!(k in out)) out[k] = v;
    }
  }
  return out;
}

/** The full message bundles: the two main files plus every part file. */
export const MESSAGES: Record<Locale, Messages> = {
  en: mergeTrees(en as Tree, partsEn as Tree[]) as Messages,
  kh: mergeTrees(kh as Tree, partsKh as Tree[]) as Messages,
};

const BUNDLES = MESSAGES;

export function isLocale(v: string | undefined | null): v is Locale {
  return !!v && (LOCALES as readonly string[]).includes(v);
}

export function toHtmlLang(locale: Locale): "km" | "en" {
  return locale === "kh" ? "km" : "en";
}

export function toIntlLocale(locale: Locale): string {
  return locale === "kh" ? "km-KH" : "en-US";
}

function lookup(bundle: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), bundle);
}

/** Dot-path lookup with English fallback and {{var}} interpolation. */
export function translator(locale: Locale) {
  return (key: string, vars?: Record<string, string | number | bigint | null | undefined>): string => {
    const raw = lookup(BUNDLES[locale], key) ?? lookup(BUNDLES.en, key);
    if (typeof raw !== "string") return key;
    if (!vars) return raw;
    return raw.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{{${k}}}`));
  };
}

export function formatLocalizedDate(date: string | number | Date, locale: Locale, options?: Intl.DateTimeFormatOptions): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(toIntlLocale(locale), options ?? { dateStyle: "medium" }).format(d);
}

export function formatLocalizedNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(toIntlLocale(locale), options).format(value);
}
