/* Full animated loading skeleton for the public Home page. */
import { HomeSectionSkeleton } from "@/features/categories/components/home-screen";
import { getT } from "@/i18n/server";
import { HeroSkeleton } from "@/components/custom";

/** Route component: home loading. */
export default async function HomeLoading() {
  const { t } = await getT();
  return (
    <div className="dn-stack space-y-10 lg:space-y-14" aria-busy="true" aria-label={t("loading.home")}>
      <HeroSkeleton />

      <HomeSectionSkeleton categories />
      <HomeSectionSkeleton />
      <HomeSectionSkeleton />
    </div>
  );
}
