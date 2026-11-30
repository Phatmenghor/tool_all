import type { Metadata } from "next";
import { CategoryCard } from "@/components/site/category-card";
import { ToolCard } from "@/components/site/tool-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { CategoryIcon } from "@/components/site/category-icon";
import { SearchBox } from "@/components/site/search-box";
import { serverGet } from "@/lib/api-server";
import { SITE_NAME, absoluteUrl, breadcrumbLd, clip } from "@/lib/site";
import { CategoryDetail } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await serverGet<CategoryDetail>(`/api/v1/public/categories/${slug}`);
  const c = d.category;
  const title = c.seoTitle?.replace(/\s*\|\s*ShadowTools$/i, "") || c.name;
  const active = c.status === "ACTIVE";
  return {
    title,
    description: clip(c.seoDescription || c.description, 158),
    alternates: { canonical: `/categories/${c.slug}` },
    // Planned categories are listed for visitors but kept out of the index until they offer working tools.
    robots: active ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title: `${title} | ${SITE_NAME}`, description: clip(c.seoDescription, 158), url: absoluteUrl(`/categories/${c.slug}`) },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { category: c, tools, relatedCategories } = await serverGet<CategoryDetail>(`/api/v1/public/categories/${slug}`);
  const active = c.status === "ACTIVE";
  return (
    <div className="space-y-10">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Categories", path: "/categories" }, { name: c.name, path: `/categories/${c.slug}` }])} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Categories", href: "/categories" }, { name: c.name }]} />
      <header className="space-y-3">
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight"><CategoryIcon name={c.icon} className="h-8 w-8 text-primary" /> {c.name}</h1>
        <p className="max-w-3xl text-muted-foreground">
          {active ? `${c.implementedTools} of ${c.plannedTools} ${c.name.toLowerCase()} are available now.` : `${c.plannedTools} tools are planned for this category. They are not available yet.`}
        </p>
        {active && <div className="max-w-md"><SearchBox placeholder={`Search ${c.name.toLowerCase()}`} /></div>}
      </header>

      <section aria-label={`${c.name} list`} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tools.map((t) => <ToolCard key={t.id} tool={t} />)}
      </section>

      {c.introContent && (
        <section className="max-w-3xl space-y-3" aria-label={`About ${c.name}`}>
          <h2 className="text-xl font-semibold">About {c.name}</h2>
          <p className="leading-relaxed text-muted-foreground">{c.introContent}</p>
        </section>
      )}

      <section aria-label="Related categories" className="space-y-4">
        <h2 className="text-xl font-semibold">Other categories</h2>
        <div className="grid gap-4 sm:grid-cols-2">{relatedCategories.map((r) => <CategoryCard key={r.id} category={r} />)}</div>
      </section>
    </div>
  );
}
