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

/** Local Khmer fallbacks for PDF UI lines added before central i18n consolidation. */
const EXTRA_KH: Record<string, string> = {
  "No pages match “{{spec}}” in this {{total}}-page PDF.":
    "គ្មានទំព័រណាមួយត្រូវនឹង “{{spec}}” ក្នុងឯកសារ PDF {{total}} ទំព័រនេះទេ។",
  "Some ranges do not match this {{total}}-page PDF. Fix them before splitting.":
    "ជួរទំព័រខ្លះមិនត្រូវនឹងឯកសារ PDF {{total}} ទំព័រនេះទេ។ សូមកែវាមុននឹងបំបែក។",
};

export type PdfUiT = ((en: string, vars?: Record<string, string | number>) => string) & { kh: boolean };

/** `tr("English text", { n: 3 })`: the line for the current language, {{vars}} filled in. */
export function usePdfUi(): PdfUiT {
  const { locale, t } = useOptionalI18n();
  return useMemo(() => {
    const translate = ((line: string, vars?: Record<string, string | number>) => {
      const id = KEY_OF[line];
      if (id) return t(`pdfUi.${id}`, vars);
      const raw = locale === "kh" && line in EXTRA_KH ? EXTRA_KH[line] : line;
      const text = raw.startsWith("verb:") ? raw.slice(5) : raw;
      return vars ? text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{{${k}}}`)) : text;
    }) as PdfUiT;
    return Object.assign(translate, { kh: locale === "kh" });
  }, [locale, t]);
}
