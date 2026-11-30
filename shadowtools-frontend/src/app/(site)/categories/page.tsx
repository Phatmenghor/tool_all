import type { Metadata } from "next";
import { CategoryCard } from "@/components/site/category-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { serverGet } from "@/lib/api-server";
import { CategorySummary } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend
export const metadata: Metadata = {
  title: "Tool categories",
  description: "All 15 ShadowTools categories: PDF, image, AI, developer, calculators, SEO, text, QR, audio, video, education, business, date & time, security and design tools.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const categories = await serverGet<CategorySummary[]>("/api/v1/public/categories");
  return (
    <div className="space-y-8">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Categories" }]} />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Tool categories</h1>
        <p className="text-muted-foreground">PDF tools are available now. The other categories are planned and will be released one at a time.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{categories.map((c) => <CategoryCard key={c.id} category={c} />)}</div>
    </div>
  );
}
