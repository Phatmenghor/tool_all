/** Sitemap. */
import type { MetadataRoute } from "next";
import { serverGet } from "@/lib/api-server";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend

interface Entry {
  path: string;
  lastModified?: string;
}

/** Built from the backend: categories, working tools only (planned tools are not advertised). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await serverGet<Entry[]>("/api/v1/public/sitemap", 600);
  const fixed = ["", "/tools", "/categories", "/privacy", "/terms"];
  return [
    ...fixed.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.6 })),
    ...entries.map((e) => ({
      url: `${SITE_URL}${e.path}`,
      lastModified: e.lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
