/* Slug generation and URL word analysis for the SEO tools. */

export const STOPWORDS = new Set(
  "a an and are as at be but by for from has have he i in is it its of on or she that the their they this to was we were will with you your".split(
    " ",
  ),
);

const MAP: Record<string, string> = {
  ß: "ss",
  æ: "ae",
  Æ: "AE",
  œ: "oe",
  Œ: "OE",
  ø: "o",
  Ø: "O",
  đ: "d",
  Đ: "D",
  ð: "d",
  þ: "th",
  ł: "l",
  Ł: "L",
  ı: "i",
  ħ: "h",
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ы: "y",
  э: "e",
  ю: "yu",
  я: "ya",
  α: "a",
  β: "b",
  γ: "g",
  δ: "d",
  ε: "e",
  ζ: "z",
  η: "i",
  θ: "th",
  ι: "i",
  κ: "k",
  λ: "l",
  μ: "m",
  ν: "n",
  ξ: "x",
  ο: "o",
  π: "p",
  ρ: "r",
  σ: "s",
  ς: "s",
  τ: "t",
  υ: "y",
  φ: "f",
  χ: "ch",
  ψ: "ps",
  ω: "o",
  "&": " and ",
  "@": " at ",
  "%": " percent ",
  "€": " euro ",
  "£": " pound ",
  $: " dollar ",
};

export interface SlugOptions {
  separator: string;
  lowercase: boolean;
  maxLength: number;
  removeStopwords: boolean;
  keepUnicode: boolean;
  transliterate: boolean;
}

export function slugify(text: string, o: SlugOptions): string {
  let s = text.normalize("NFKD");
  if (!o.keepUnicode) s = s.replace(/\p{M}/gu, "");
  else s = s.normalize("NFC");
  if (o.transliterate) {
    let t = "";
    for (const ch of s) {
      const lower = ch.toLowerCase();
      t += MAP[ch] !== undefined ? MAP[ch] : MAP[lower] !== undefined ? (ch === lower ? MAP[lower] : MAP[lower].toUpperCase()) : ch;
    }
    s = t;
  }
  if (o.lowercase) s = s.toLowerCase();
  const re = o.keepUnicode ? /[^\p{L}\p{N}\p{M}]+/gu : /[^A-Za-z0-9]+/g;
  let words = s.split(re).filter(Boolean);
  if (o.removeStopwords) {
    const kept = words.filter((w) => !STOPWORDS.has(w.toLowerCase()));
    if (kept.length) words = kept;
  }
  let out = "";
  for (const w of words) {
    const next = out ? out + o.separator + w : w;
    if (o.maxLength > 0 && next.length > o.maxLength) {
      if (!out) out = w.slice(0, o.maxLength);
      break;
    }
    out = next;
  }
  return out;
}

/** Words of a URL path or slug: splits on separators, camelCase and digits boundaries. */
export function pathWords(path: string): string[] {
  let dec = path;
  try {
    dec = decodeURIComponent(path);
  } catch {
    /* keep raw */
  }
  return dec
    .replace(/\.[A-Za-z0-9]{1,5}(?=$|\/)/g, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
