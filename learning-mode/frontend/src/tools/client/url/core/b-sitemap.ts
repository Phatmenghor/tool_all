/* Sitemap parsing (sitemaps.org XML urlset and sitemapindex, plain text lists) with the entry fields the tools need. */
import { parseXml } from "./b-html";

export interface SitemapEntry {
  loc: string;
  lastmod: string;
  changefreq: string;
  priority: string;
  alternates: { hreflang: string; href: string }[];
  images: string[];
}
export interface Sitemap {
  kind: "urlset" | "sitemapindex" | "text";
  entries: SitemapEntry[];
  warnings: string[];
}

const empty = (loc: string): SitemapEntry => ({ loc, lastmod: "", changefreq: "", priority: "", alternates: [], images: [] });
const childText = (el: Element, name: string): string => {
  for (const c of el.children) if (c.localName === name) return (c.textContent ?? "").trim();
  return "";
};

export function parseSitemap(text: string, max = 100_000): Sitemap | null {
  const warnings: string[] = [];
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("<")) {
    const entries = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^https?:\/\//i.test(l))
      .slice(0, max)
      .map(empty);
    return { kind: "text", entries, warnings };
  }
  const doc = parseXml(trimmed);
  if (!doc) return null;
  const root = doc.documentElement;
  const kind = root.localName === "sitemapindex" ? "sitemapindex" : root.localName === "urlset" ? "urlset" : null;
  if (!kind) return null;
  const entries: SitemapEntry[] = [];
  for (const el of root.children) {
    if (el.localName !== (kind === "urlset" ? "url" : "sitemap")) continue;
    const e = empty(childText(el, "loc"));
    e.lastmod = childText(el, "lastmod");
    e.changefreq = childText(el, "changefreq");
    e.priority = childText(el, "priority");
    for (const c of el.children) {
      if (c.localName === "link" && c.getAttribute("rel") === "alternate" && c.getAttribute("hreflang"))
        e.alternates.push({ hreflang: c.getAttribute("hreflang")!, href: c.getAttribute("href") ?? "" });
      if (c.localName === "image") {
        const l = childText(c, "loc");
        if (l) e.images.push(l);
      }
    }
    if (e.loc) entries.push(e);
    if (entries.length >= max) {
      warnings.push(`Stopped at ${max} entries`);
      break;
    }
  }
  if (entries.length > 50_000) warnings.push("More than 50,000 URLs: the sitemap protocol allows 50,000 per file");
  return { kind, entries, warnings };
}
