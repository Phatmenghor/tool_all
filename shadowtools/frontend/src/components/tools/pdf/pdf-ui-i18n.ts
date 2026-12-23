"use client";

/* Text for the PDF page tools (sign, split, page picker, position placers). The text lives in en.json / kh.json under "pdfUi";
 * components keep writing the English line, which is mapped to its key here. Unknown lines fall back to the English given. */
import { useMemo } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import en from "@/i18n/messages/en.json";

/** English line (or "verb:word") to its pdfUi key. */
const KEY_OF: Record<string, string> = Object.fromEntries(
  Object.entries(en.pdfUi).map(([id, text]) => [id.startsWith("verb") ? `verb:${text}` : text, id]),
);

export type PdfUiT = ((en: string, vars?: Record<string, string | number>) => string) & { kh: boolean };

/** `tr("English text", { n: 3 })`: the line for the current language, {{vars}} filled in. */
export function usePdfUi(): PdfUiT {
  const { locale, t } = useOptionalI18n();
  return useMemo(() => {
    const translate = ((line: string, vars?: Record<string, string | number>) => {
      const id = KEY_OF[line];
      if (id) return t(`pdfUi.${id}`, vars);
      const text = line.startsWith("verb:") ? line.slice(5) : line;
      return vars ? text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{{${k}}}`)) : text;
    }) as PdfUiT;
    return Object.assign(translate, { kh: locale === "kh" });
  }, [locale, t]);
}
