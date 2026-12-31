/* Full animated loading skeleton for the public Home page. */
import { getT } from "@/i18n/server";
import { AppSkeleton, CategoryGridSkeleton, HeroSkeleton, ToolGridSkeleton } from "@/components/custom";

/** Route component: home loading. */
export default async function HomeLoading() {
  const { t } = await getT();
  return (
    <div className="dn-stack space-y-10 lg:space-y-14" aria-busy="true" aria-label={t("loading.home")}>
      <HeroSkeleton />

      {/* categories, popular tools, all tools */}
      {[6, 12, 12].map((count, i) => (
        <section key={i} className="space-y-4">
          <AppSkeleton className="h-7 w-48 rounded-lg" />
          {i === 0 ? <CategoryGridSkeleton count={count} /> : <ToolGridSkeleton count={count} />}
        </section>
      ))}
    </div>
  );
}
