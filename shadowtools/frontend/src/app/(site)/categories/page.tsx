import type { Metadata } from "next";
import { CategoryGrid } from "@/components/site/category-grid";
import { getT } from "@/i18n/server";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Tool categories",
  description: "Browse every ShadowTools PDF category and open the tools inside.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const [{ t }, categories] = await Promise.all([getT(), catalogServerService.getCategories(0)]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("nav.categories")}</h1>
        <p className="mt-1 text-muted-foreground">{categories.length} {t("nav.categories").toLowerCase()}</p>
      </div>
      <CategoryGrid categories={categories} />
    </div>
  );
}
