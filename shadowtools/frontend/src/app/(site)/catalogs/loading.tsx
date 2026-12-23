/* Full animated loading skeleton for the /catalogs page. */
import { getT } from "@/i18n/server";
import { AppSkeleton, CatalogGridSkeleton } from "@/components/custom";

/** Route component: catalogs loading. */
export default async function CatalogsLoading() {
  const { t } = await getT();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={t("loading.catalogs")}>
      <div className="space-y-2">
        <AppSkeleton className="h-9 w-52 rounded-xl" />
        <AppSkeleton className="h-5 w-32 rounded-md" />
      </div>
      <CatalogGridSkeleton count={12} />
    </div>
  );
}
