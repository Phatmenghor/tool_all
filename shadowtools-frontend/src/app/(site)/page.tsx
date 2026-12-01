import type { Metadata } from "next";
import { Flame, Globe, Lock, ShieldCheck, Zap } from "lucide-react";
import {
  AdSlot,
  AppButton,
  AppIcon,
  AppImage,
  AppLink,
  CategoryGrid,
  FadeIn,
  PageSection,
  SearchBox,
  Tilt3D,
  ToolGrid,
} from "@/components/custom";
import { JsonLd } from "@/components/site/json-ld";
import { ROUTES } from "@/constants";
import { getT } from "@/i18n/server";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} — All-in-One Online Tools` },
  description: "Fast, private online PDF and productivity tools. Merge, split, compress, convert and edit documents online.",
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const { t } = await getT();
  const { categories, popular, recent, featured, settings } = await catalogServerService.getHomePageData();
  const adsEnabled = settings["ads.enabled"] === "true";

  return (
    <div className="space-y-8">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: SITE_NAME,
          url: SITE_URL,
          potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/search?q={query}`, "query-input": "required name=query" },
        }}
      />

      {/* Hero Section */}
      <FadeIn>
        <section
          className="overflow-hidden rounded-[20px] border border-[var(--border-subtle-hex)] px-5 py-7 shadow-sm sm:px-8 sm:py-9 lg:px-10 lg:py-10"
          style={{ backgroundImage: "var(--bg-hero)" }}
        >
          <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="space-y-5 lg:col-span-7">
              <h1 className="text-[clamp(2rem,4vw,3.25rem)] font-bold leading-[1.35] tracking-[-0.02em] text-[var(--text-primary)]">
                {t("hero.titlePrefix")}{" "}
                <span className="text-[var(--brand-accent)]">
                  {t("hero.titleHighlight")}
                </span>
              </h1>
              <p className="max-w-[62ch] text-[1.0625rem] font-normal leading-[1.7] text-[var(--text-secondary)]">
                {t("hero.subtitle")}
              </p>
              <div className="max-w-xl">
                <SearchBox size="lg" placeholder={t("hero.searchPlaceholder")} />
              </div>
              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-medium text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <AppIcon icon={Zap} size="sm" className="text-[var(--brand-primary)]" /> {t("hero.fastSecure")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <AppIcon icon={ShieldCheck} size="sm" className="text-[var(--brand-primary)]" /> {t("hero.freeToStart")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <AppIcon icon={Globe} size="sm" className="text-[var(--brand-primary)]" /> {t("hero.worksEverywhere")}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <Tilt3D intensity={10} className="mx-auto max-w-sm lg:max-w-md">
                <AppImage
                  src="/images/hero-tools.jpg"
                  alt="ShadowTools 3D floating tool icons"
                  width={800}
                  height={600}
                  priority
                  frameClassName="shadow-xl"
                />
              </Tilt3D>
            </div>
          </div>
        </section>
      </FadeIn>

      {/* Browse Categories */}
      <FadeIn delay={0.05}>
        <div className="rounded-2xl border border-[var(--border-subtle-hex)] bg-[var(--bg-surface)] p-4 shadow-sm sm:p-5">
          <PageSection title={t("home.categories")} href={ROUTES.PUBLIC.CATEGORIES} linkLabel={t("common.viewAll")}>
            <CategoryGrid categories={categories} />
          </PageSection>
        </div>
      </FadeIn>

      {/* Popular Tools */}
      <FadeIn delay={0.05}>
        <PageSection
          title={t("home.popular")}
          icon={<AppIcon icon={Flame} size="md" className="text-warning" />}
          href={ROUTES.PUBLIC.POPULAR}
          linkLabel={t("common.viewAll")}
        >
          <ToolGrid tools={popular} />
        </PageSection>
      </FadeIn>

      {/* Future Inline Ad Placement */}
      <AdSlot enabled={adsEnabled} slotId={settings["ads.slot.inline"] || settings["ads.slot.header"]} placement="inline" />

      {/* Featured Tools */}
      {featured.length > 0 && (
        <FadeIn delay={0.05}>
          <PageSection title={t("home.featured")} href={ROUTES.PUBLIC.TOOLS} linkLabel={t("nav.tools")}>
            <ToolGrid tools={featured} />
          </PageSection>
        </FadeIn>
      )}

      {/* Recently Added Tools */}
      <FadeIn delay={0.05}>
        <PageSection title={t("home.recent")} href={ROUTES.PUBLIC.RECENT} linkLabel={t("common.viewAll")}>
          <ToolGrid tools={recent} />
        </PageSection>
      </FadeIn>

      {/* Private & Reliable Strip */}
      <FadeIn delay={0.05}>
        <section className="rounded-2xl border border-[var(--border-subtle-hex)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6" aria-label={t("home.whyTitle")}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-[1.25rem] font-bold leading-[1.45] tracking-tight text-[var(--text-primary)]">{t("home.whyTitle")}</h2>
            <AppButton asChild variant="outline" className="rounded-full">
              <AppLink href={ROUTES.PUBLIC.TOOLS}>{t("hero.browse")}</AppLink>
            </AppButton>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Lock, title: t("home.whyPrivateTitle"), text: t("home.whyPrivateText") },
              { icon: ShieldCheck, title: t("home.whyHonestTitle"), text: t("home.whyHonestText") },
              { icon: Zap, title: t("home.whyFastTitle"), text: t("home.whyFastText") },
            ].map(({ icon, title, text }) => (
              <div key={title} className="space-y-1.5 rounded-xl border border-[var(--border-subtle-hex)] bg-[var(--bg-page)] p-4">
                <AppIcon icon={icon} size="md" className="text-[var(--brand-primary)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </FadeIn>
    </div>
  );
}
