/** Render-time Khmer for English text that comes from tool categories (PDF category and tool definitions). */

/** Short stable hash of the full text, so long strings that share a prefix get different keys. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Key under `categoryText` for an English category string. */
export function categoryTextKey(english: string): string {
  const slug = english
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug.length > 48 ? `${slug.slice(0, 40)}_${hash(english)}` : slug;
}

/** True for a shouting word such as "UPPERCASE", which can mean something else than its lower-case twin ("Uppercase"). */
const isAllCaps = (english: string) => /[A-Z]{2}/.test(english) && !/[a-z]/.test(english);

/** Literal values that share a key with a translated label ("max-age" and "Max Age"); the user must see them as written. */
const LITERALS = new Set(["json", ".env", "__Host-", "max-age", "non-ascii", "url-safe", "env_file", "read-only", "no-edit"]);

/** The key drops punctuation, so "Width" and "Width (%)" share one entry. A "(%)" the English never had must not appear (a pixel width read "Width (%)"). */
export function keepUnitOnlyWhenAsked(english: string, translated: string): string {
  if (english.includes("%")) return translated;
  return translated.replace(/\s*\(%\)\s*$/, "");
}

/** The translation of an English category string, or undefined when none exists. */
export function lookupCategoryText(t: (key: string) => string, english: string | undefined | null): string | undefined {
  if (!english || LITERALS.has(english)) return undefined;
  const slug = categoryTextKey(english);
  // An all-caps string may have its own `<key>_caps` entry because the key itself ignores case.
  const keys = isAllCaps(english) ? [`categoryText.${slug}_caps`, `categoryText.${slug}`] : [`categoryText.${slug}`];
  for (const key of keys) {
    const out = t(key);
    if (out !== key) return keepUnitOnlyWhenAsked(english, out);
  }
  return undefined;
}

/** Returns the translation of an English category string, or the string itself when none exists. */
export function localizeCategoryText<T extends string | undefined>(t: (key: string) => string, english: T): T {
  if (!english) return english;
  return (lookupCategoryText(t, english) ?? english) as T;
}
