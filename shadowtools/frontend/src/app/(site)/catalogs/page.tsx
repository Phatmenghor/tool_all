/** Page for the catalogs route. */
import type { Metadata } from "next";
import { CatalogGrid } from "@/components/site/catalog-grid";
import { getT } from "@/i18n/server";
import { catalogServerService } from "@/features/catalogs/catalogs.service";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";
/** Translated title and description for the catalogs page. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.catalogsTitle"), description: t("meta.catalogsDescription"), alternates: { canonical: "/catalogs" } };
}

/** Route component: catalogs page. */
export default async function CatalogsPage() {
  const [{ t }, catalogs] = await Promise.all([getT(), catalogServerService.getCatalogs(0)]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("nav.catalogs")}</h1>
        <p className="mt-1 text-muted-foreground">
          {catalogs.length} {t("nav.catalogs").toLowerCase()}
        </p>
      </div>
      <CatalogGrid catalogs={catalogs} emptyTitle={t("catalog.noCatalogs")} />
    </div>
  );
}
