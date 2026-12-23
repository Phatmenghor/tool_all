/** Maps English text from the PDF tool catalog to a translation key, so labels can be localised at render time. */

/** Key under `pdfText` for an English catalog string. */
export function catalogTextKey(english: string): string {
  return english
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

/** Returns the translation of an English catalog string, or the string itself when none exists. */
export function localizeCatalogText<T extends string | undefined>(t: (key: string) => string, english: T): T {
  if (!english) return english;
  const key = `pdfText.${catalogTextKey(english)}`;
  const out = t(key);
  return (out === key ? english : out) as T;
}
