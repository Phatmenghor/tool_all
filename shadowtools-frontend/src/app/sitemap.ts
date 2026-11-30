import type { MetadataRoute } from "next";
import { serverGet } from "@/lib/api-server";
import { SITE_URL } from "@/lib/site";
import { BlogSummary, Paged } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend

interface Entry { path: string; lastModified?: string }

/** Built from the backend: categories, working tools only (planned tools are not advertised) and published posts. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [entries, posts] = await Promise.all([
    serverGet<Entry[]>("/api/v1/public/sitemap", 600),
    serverGet<Paged<BlogSummary>>("/api/v1/public/blog?pageSize=50", 600),
  ]);
  const fixed = ["", "/tools", "/categories", "/popular", "/recent", "/pricing", "/blog", "/about", "/contact", "/faq", "/privacy", "/terms", "/cookies"];
  return [
    ...fixed.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.6 })),
    ...entries.map((e) => ({ url: `${SITE_URL}${e.path}`, lastModified: e.lastModified, changeFrequency: "weekly" as const, priority: e.path.startsWith("/tools/") ? 0.8 : 0.7 })),
    ...posts.content.map((p) => ({ url: `${SITE_URL}/blog/${p.slug}`, lastModified: p.publishedAt ?? undefined, priority: 0.5 })),
  ];
}
