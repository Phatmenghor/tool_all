/** Translator for plain (non-React) browser code such as libraries and engines: reads the language the page is showing. */
import { DEFAULT_LOCALE, translator, type Locale } from "./index";

/** The language the page currently shows (the <html lang> set by the root layout); English when there is no document. */
export function runtimeLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  return document.documentElement.lang === "km" ? "kh" : "en";
}

/** Looks up a message key in the current page language. */
export function runtimeT(key: string, vars?: Record<string, string | number | bigint | null | undefined>): string {
  return translator(runtimeLocale())(key, vars);
}
