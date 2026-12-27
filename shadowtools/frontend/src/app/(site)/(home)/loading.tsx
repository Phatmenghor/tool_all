/* Full animated loading skeleton for the public Home page. */
import { getT } from "@/i18n/server";
import { AppSkeleton, HeroSkeleton, ToolGridSkeleton } from "@/components/custom";

/** Route component: home loading. */
export default async function HomeLoading() {
  const { t } = await getT();
  return (
    <div className="space-y-8" aria-busy="true" aria-label={t("loading.home")}>
      <HeroSkeleton />

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <AppSkeleton className="h-7 w-44 rounded-lg" />
          <AppSkeleton className="h-5 w-20 rounded-md" />
        </div>
        <ToolGridSkeleton count={8} />
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <AppSkeleton className="h-7 w-48 rounded-lg" />
          <AppSkeleton className="h-5 w-20 rounded-md" />
        </div>
        <ToolGridSkeleton count={12} />
      </section>

      <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <AppSkeleton className="h-6 w-52 rounded-lg" />
          <AppSkeleton className="h-9 w-36 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <AppSkeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      </section>
    </div>
  );
}
