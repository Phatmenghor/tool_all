/** Page for the maintenance route. */
import { ErrorState } from "@/components/site/error-state";
import { catalogServerService } from "@/features/catalogs/catalogs.service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Scheduled Maintenance",
  robots: { index: false, follow: false },
};

export default async function MaintenancePage() {
  const settings = await catalogServerService.getPublicSettings(30);
  const customMessage = settings["site.maintenanceMessage"]?.trim();
  return <ErrorState variant="maintenance" description={customMessage || undefined} />;
}
