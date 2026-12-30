/* Full animated loading skeleton for /tools/[category] pages. */
import { getT } from "@/i18n/server";
import { AppSkeleton, ToolGridSkeleton } from "@/components/custom";

/** Route component: category tools loading. */
export default async function CategoryToolsLoading() {
  const { t } = await getT();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={t("loading.categoryTools")}>
      <div className="space-y-2">
        <AppSkeleton className="h-4 w-40 rounded-md" />
        <AppSkeleton className="h-9 w-64 rounded-xl" />
        <AppSkeleton className="h-5 w-96 max-w-full rounded-md" />
      </div>
      <ToolGridSkeleton count={12} />
    </div>
  );
}
