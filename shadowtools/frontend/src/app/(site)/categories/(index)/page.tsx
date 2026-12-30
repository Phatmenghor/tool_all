/** Page for the categories route: every category with its subcategories. */
import type { Metadata } from "next";
import { CategoryBrowser } from "@/features/categories/components/category-browser";
import { getT } from "@/i18n/server";
import { categoryServerService } from "@/features/categories/categories.service";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";
/** Translated title and description for the categories page. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.categoriesTitle"), description: t("meta.categoriesDescription"), alternates: { canonical: "/categories" } };
}

/** Route component: categories page. */
export default async function CategoriesPage() {
  const [tree, firstPage] = await Promise.all([
    categoryServerService.getTree(0),
    // only for the total: the same count /tools shows
    categoryServerService.getToolsPage(1).catch(() => undefined),
  ]);
  return <CategoryBrowser tree={tree} totalTools={firstPage?.totalElements} />;
}
