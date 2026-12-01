import type { Metadata } from "next";
import { CategoryGrid, PageHeader } from "@/components/custom";
import { ROUTES } from "@/constants";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Tool categories",
  description: "All 15 ShadowTools categories: PDF, image, AI, developer, calculators, SEO, text, QR, audio, video, education, business, date & time, security and design tools.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const categories = await catalogServerService.getCategories();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tool categories"
        description="PDF tools are available now. The other categories are planned and will be released one at a time."
        breadcrumbs={[{ name: "Home", href: ROUTES.PUBLIC.HOME }, { name: "Categories" }]}
      />
      <CategoryGrid categories={categories} className="lg:grid-cols-3" />
    </div>
  );
}
