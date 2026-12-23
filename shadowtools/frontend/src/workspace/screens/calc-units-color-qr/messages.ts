"use client";

/* Calculator, converter, date/time, colour and QR screens: translator over the central `screens.calc.*` keys. */
import { useMemo } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { Locale } from "@/i18n";

type Vars = Record<string, string | number>;

/** "totalInterest" -> "Total interest" for keys that have no translation. */
export function friendlyKey(k: string): string {
  const spaced = k
    .replace(/([A-Z])/g, " $1")
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export interface Msg {
  (key: string, vars?: Vars): string;
  /** Label of a result field ("k.<name>"), or a readable version of the name. */
  label: (name: string) => string;
  /** A value the engine wrote in English (a weekday, a category) in the visitor's language, or as it is. */
  val: (text: string) => string;
}

/** Builds the screen translator from the app's `t`. */
export function makeMsg(t: (key: string, vars?: Vars) => string): Msg {
  const find = (key: string): string | undefined => {
    const full = `screens.calc.${key}`;
    const out = t(full);
    return out === full ? undefined : out;
  };
  const fn = ((key: string, vars?: Vars) => (find(key) === undefined ? key : t(`screens.calc.${key}`, vars))) as Msg;
  fn.label = (name) => find(`k.${name}`) ?? friendlyKey(name);
  fn.val = (text) => find(`v.${text}`) ?? text;
  return fn;
}

/** Screen translator plus the active locale. */
export function useMsg(): { m: Msg; locale: Locale } {
  const { locale, t } = useOptionalI18n();
  const m = useMemo(() => makeMsg(t), [t]);
  return { m, locale };
}
