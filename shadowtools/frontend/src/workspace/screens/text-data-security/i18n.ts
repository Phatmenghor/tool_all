/* Typed translator for the text, CSV and security screens: reads the `screens.tds.*` keys in the central message files. */
import { useCallback } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import type en from "@/i18n/messages/en.json";

export type TdsKey = keyof typeof en.screens.tds;

/** Returns a translator for text, CSV and security screen text in the visitor's language. */
export function useTds() {
  const { t } = useOptionalI18n();
  return useCallback((key: TdsKey, vars?: Record<string, string | number>) => t(`screens.tds.${key}`, vars), [t]);
}
