/* Full animated loading skeleton for the /catalogs page. */
import { AppSkeleton, CatalogGridSkeleton } from "@/components/custom";

export default function CatalogsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading catalogs">
      <div className="space-y-2">
        <AppSkeleton className="h-9 w-52 rounded-xl" />
        <AppSkeleton className="h-5 w-32 rounded-md" />
      </div>
      <CatalogGridSkeleton count={12} />
    </div>
  );
}
