/** Page for the maintenance route. */
import type { Metadata } from "next";
import { ErrorState } from "@/components/site/error-state";
import { getT } from "@/i18n/server";
import { catalogServerService } from "@/features/catalogs/catalogs.service";

export const dynamic = "force-dynamic";

/** Translated title for the maintenance page (not indexed). */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.maintenanceTitle"), robots: { index: false, follow: false } };
}

export default async function MaintenancePage() {
  const settings = await catalogServerService.getPublicSettings(30);
  const customMessage = settings["site.maintenanceMessage"]?.trim();
  return <ErrorState variant="maintenance" description={customMessage || undefined} />;
}
