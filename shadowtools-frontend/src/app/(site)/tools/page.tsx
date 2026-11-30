import type { Metadata } from "next";
import Link from "next/link";
import { ToolCard } from "@/components/site/tool-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { CategoryIcon } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { serverGet } from "@/lib/api-server";
import { CategorySummary, Paged, ToolSummary } from "@/types/catalog";
import { serverPost } from "@/lib/api-server";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend
export const metadata: Metadata = {
  title: "All online tools",
  description: "Browse every ShadowTools tool by category: PDF tools available now, with image, AI, developer, calculator and more on the roadmap.",
  alternates: { canonical: "/tools" },
};

export default async function AllToolsPage() {
  const [categories, all] = await Promise.all([
    serverGet<CategorySummary[]>("/api/v1/public/categories"),
    serverPost<Paged<ToolSummary>>("/api/v1/public/tools/all", { pageSize: 100, sortBy: "sortOrder" }),
  ]);
  return (
    <div className="space-y-10">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "All tools" }]} />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">All tools</h1>
        <p className="text-muted-foreground">{all.totalElements} tools across {categories.length} categories. Tools marked &quot;Soon&quot; are planned and do not process files yet.</p>
      </header>
      {categories.map((c) => {
        const tools = all.content.filter((t) => t.categorySlug === c.slug);
        if (!tools.length) return null;
        return (
          <section key={c.id} aria-labelledby={`cat-${c.slug}`} className="space-y-4">
            <h2 id={`cat-${c.slug}`} className="flex items-center gap-2 text-xl font-semibold">
              <CategoryIcon name={c.icon} className="h-5 w-5 text-primary" />
              <Link href={ROUTES.PUBLIC.CATEGORY(c.slug)} className="hover:text-primary hover:underline">{c.name}</Link>
              <span className="text-sm font-normal text-muted-foreground">({tools.length})</span>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{tools.map((t) => <ToolCard key={t.id} tool={t} />)}</div>
          </section>
        );
      })}
    </div>
  );
}
