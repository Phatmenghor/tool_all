/* Full animated loading skeleton for the /categories page. */
import { getT } from "@/i18n/server";
import { AppSkeleton, CategoryGridSkeleton } from "@/components/custom";

/** Route component: categories loading. */
export default async function CategoriesLoading() {
  const { t } = await getT();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={t("loading.categories")}>
      <div className="space-y-2">
        <AppSkeleton className="h-9 w-52 rounded-xl" />
        <AppSkeleton className="h-5 w-32 rounded-md" />
      </div>
      <CategoryGridSkeleton count={12} />
    </div>
  );
}
