import { ReactNode } from "react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { AdSlot } from "@/components/site/ad-slot";
import { AnnouncementBanner } from "@/components/site/announcement-banner";
import { getT } from "@/i18n/server";
import { serverGet, serverGetOptional } from "@/lib/api-server";
import { CategorySummary } from "@/types/catalog";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { t, locale } = await getT();
  const [categories, settings] = await Promise.all([
    serverGet<CategorySummary[]>("/api/v1/public/categories", 300),
    serverGetOptional<Record<string, string>>("/api/v1/public/settings", {}, 120),
  ]);
  const adsEnabled = settings["ads.enabled"] === "true";
  return (
    <div className="public-shell flex min-h-screen flex-col">
      <AnnouncementBanner message={settings["site.announcement"]} />
      <SiteHeader
        locale={locale}
        labels={{ tools: t("nav.tools"), categories: t("nav.categories"), history: "My History", signIn: t("nav.signIn"), dashboard: t("nav.dashboard"), signOut: t("nav.signOut"), search: t("hero.searchPlaceholder") }}
      />
      <main id="main" className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-8 sm:px-6 lg:px-10">
        <AdSlot enabled={adsEnabled} slotId={settings["ads.slot.header"]} placement="header" className="mb-6" />
        {children}
      </main>
      <SiteFooter labels={{ tagline: t("footer.tagline"), product: t("footer.product"), company: t("footer.company"), legal: t("footer.legal"), rights: t("footer.rights") }} categories={categories} />
    </div>
  );
}
