"use client";

/* Typed translator for the media studio: reads the `screens.media.*` keys in the central message files. */
import { useCallback } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import type en from "@/i18n/messages/en.json";

type Key = keyof typeof en.screens.media;

export type MediaT = (key: Key, vars?: Record<string, string | number>) => string;

/** Returns a translator for media studio text in the visitor's language. */
export function useMediaT(): MediaT {
  const { t } = useOptionalI18n();
  return useCallback<MediaT>((key, vars) => t(`screens.media.${key}`, vars), [t]);
}
