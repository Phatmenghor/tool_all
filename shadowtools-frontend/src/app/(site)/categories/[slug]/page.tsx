import type { Metadata } from "next";
import { CategoryGrid, CategoryIcon, PageHeader, PageSection, SearchBox, ToolGrid } from "@/components/custom";
import { JsonLd } from "@/components/site/json-ld";
import { ROUTES } from "@/constants";
import { SITE_NAME, absoluteUrl, breadcrumbLd, clip } from "@/lib/site";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await catalogServerService.getCategoryBySlug(slug);
  const c = d.category;
  const title = c.seoTitle?.replace(/\s*\|\s*ShadowTools$/i, "") || c.name;
  const active = c.status === "ACTIVE";
  return {
    title,
    description: clip(c.seoDescription || c.description, 158),
    alternates: { canonical: `/categories/${c.slug}` },
    robots: active ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title: `${title} | ${SITE_NAME}`, description: clip(c.seoDescription, 158), url: absoluteUrl(`/categories/${c.slug}`) },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { category: c, tools, relatedCategories } = await catalogServerService.getCategoryBySlug(slug);
  const active = c.status === "ACTIVE";

  return (
    <div className="space-y-8">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Categories", path: "/categories" }, { name: c.name, path: `/categories/${c.slug}` }])} />
      <PageHeader
        title={c.name}
        icon={<CategoryIcon name={c.icon} className="h-7 w-7 text-primary" />}
        description={
          active
            ? `${c.implementedTools} of ${c.plannedTools} ${c.name.toLowerCase()} are available now.`
            : `${c.plannedTools} tools are planned for this category. They are not available yet.`
        }
        breadcrumbs={[
          { name: "Home", href: ROUTES.PUBLIC.HOME },
          { name: "Categories", href: ROUTES.PUBLIC.CATEGORIES },
          { name: c.name },
        ]}
        action={active ? <div className="max-w-md"><SearchBox placeholder={`Search ${c.name.toLowerCase()}`} /></div> : undefined}
      />

      <ToolGrid tools={tools} />

      {c.introContent && (
        <PageSection title={`About ${c.name}`}>
          <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">{c.introContent}</p>
        </PageSection>
      )}

      <PageSection title="Other categories">
        <CategoryGrid categories={relatedCategories} className="lg:grid-cols-2" />
      </PageSection>
    </div>
  );
}
