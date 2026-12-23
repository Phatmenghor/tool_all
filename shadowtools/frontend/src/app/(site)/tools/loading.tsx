/* Full animated loading skeleton for the /tools explorer page. */
import { getT } from "@/i18n/server";
import { AppSkeleton, ToolGridSkeleton } from "@/components/custom";

/** Route component: tools loading. */
export default async function ToolsLoading() {
  const { t } = await getT();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={t("loading.tools")}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <AppSkeleton className="h-9 w-48 rounded-xl" />
          <AppSkeleton className="h-5 w-36 rounded-md" />
        </div>
        <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
          <AppSkeleton className="h-11 w-full rounded-full sm:w-64" />
          <AppSkeleton className="h-11 w-full rounded-full sm:w-72" />
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-hidden pb-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <AppSkeleton key={i} className="h-7 w-24 shrink-0 rounded-full" />
        ))}
      </div>

      <ToolGridSkeleton count={15} />
    </div>
  );
}
