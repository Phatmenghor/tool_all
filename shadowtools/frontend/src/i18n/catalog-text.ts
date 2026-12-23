/** Render-time Khmer for English text that comes from tool catalogs (PDF catalog and tool definitions). */

/** Short stable hash of the full text, so long strings that share a prefix get different keys. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Key under `catalogText` for an English catalog string. */
export function catalogTextKey(english: string): string {
  const slug = english
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug.length > 48 ? `${slug.slice(0, 40)}_${hash(english)}` : slug;
}

/** Returns the translation of an English catalog string, or the string itself when none exists. */
export function localizeCatalogText<T extends string | undefined>(t: (key: string) => string, english: T): T {
  if (!english) return english;
  const key = `catalogText.${catalogTextKey(english)}`;
  const out = t(key);
  return (out === key ? english : out) as T;
}
