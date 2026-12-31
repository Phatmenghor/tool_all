/** Layout wrapper for the root routes. */
import { ReactNode } from "react";
import { PublicNavbar } from "@/components/site/public-navbar";
import { SiteFooter } from "@/components/site/site-footer";
import { AdSlot } from "@/components/site/ad-slot";
import { AnnouncementBanner } from "@/components/site/announcement-banner";
import { ErrorState } from "@/components/site/error-state";
import { getT } from "@/i18n/server";
import { categoryServerService } from "@/features/categories/categories.service";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { t, locale } = await getT();
  const settings = await categoryServerService.getPublicSettings(30);
  const maintenance = settings["site.maintenance"] === "true";
  const adsEnabled = settings["ads.enabled"] === "true";
  return (
    <div className="public-shell flex min-h-screen flex-col">
      {!maintenance && <AnnouncementBanner message={settings["site.announcement"]} />}
      <PublicNavbar
        locale={locale}
        labels={{
          tools: t("nav.tools"),
          categories: t("nav.categories"),
          favorites: t("nav.favorites"),
          history: t("nav.history"),
          signIn: t("nav.signIn"),
          signOut: t("nav.signOut"),
          search: t("hero.searchPlaceholder"),
        }}
      />
      <main id="main" className="dn-main mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {maintenance ? (
          <ErrorState variant="maintenance" description={settings["site.maintenanceMessage"] || undefined} compact />
        ) : (
          <>
            <AdSlot enabled={adsEnabled} slotId={settings["ads.slot.header"]} placement="header" className="mb-5" />
            {children}
            <AdSlot
              enabled={adsEnabled}
              slotId={settings["ads.slot.footer"] || settings["ads.slot.header"]}
              placement="inline"
              className="mt-8"
            />
          </>
        )}
      </main>
      <SiteFooter
        labels={{
          tagline: t("footer.tagline"),
          rights: t("footer.rights"),
          tools: t("nav.tools"),
          categories: t("nav.categories"),
          privacy: t("nav.privacy"),
          terms: t("nav.terms"),
        }}
      />
    </div>
  );
}
