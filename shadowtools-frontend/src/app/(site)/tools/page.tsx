import type { Metadata } from "next";
import { AppLink, CategoryIcon, PageHeader, PageSection, ToolGrid } from "@/components/custom";
import { ROUTES } from "@/constants";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "All online tools",
  description: "Browse every ShadowTools tool by category: PDF tools available now, with image, AI, developer, calculator and more on the roadmap.",
  alternates: { canonical: "/tools" },
};

export default async function AllToolsPage() {
  const [categories, all] = await Promise.all([
    catalogServerService.getCategories(),
    catalogServerService.getAllTools(100),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="All tools"
        description={`${all.totalElements} tools across ${categories.length} categories. Tools marked "Coming soon" are planned and do not process files yet.`}
        breadcrumbs={[{ name: "Home", href: ROUTES.PUBLIC.HOME }, { name: "All tools" }]}
      />
      {categories.map((c) => {
        const tools = all.content.filter((t) => t.categorySlug === c.slug);
        if (!tools.length) return null;
        return (
          <PageSection
            key={c.id}
            title={c.name}
            icon={<CategoryIcon name={c.icon} className="h-5 w-5 text-primary" />}
            action={
              <AppLink href={ROUTES.PUBLIC.CATEGORY(c.slug)} variant="muted" className="text-xs">
                {tools.length} tools
              </AppLink>
            }
          >
            <ToolGrid tools={tools} />
          </PageSection>
        );
      })}
    </div>
  );
}
