/* Home screen: hero, browse by category, popular tools and all tools (server component). */
import { Suspense } from "react";
import { Globe, ShieldCheck, Zap } from "lucide-react";
import { AdSlot, AppIcon, AppSkeleton, CategoryGridSkeleton, ToolGridSkeleton, FadeIn, PageSection, SearchBox } from "@/components/custom";
import { HeroArt } from "@/components/site/hero-art";
import { JsonLd } from "@/components/site/json-ld";
import { PopularTools } from "@/features/tool-usage/components/popular-tools";
import { getT } from "@/i18n/server";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { CategoryGrid } from "@/components/site/category-grid";
import type { CategoryNode } from "@/features/categories";
import { categoryServerService } from "@/features/categories/categories.service";
import { ToolsExplorer } from "@/features/categories/components/tools-explorer";
import { BATCH_SIZE } from "@/lib/list-batch";

/** The public home page content. */
export async function HomeScreen() {
  const { t, locale } = await getT();
  const firstPage = categoryServerService.getToolsPage(BATCH_SIZE).catch(() => undefined);

  return (
    <div className="dn-stack space-y-10 lg:space-y-14">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: SITE_NAME,
          url: SITE_URL,
          potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/search?q={query}`, "query-input": "required name=query" },
        }}
      />

      {/* Hero: open layout, no container box */}
      <section className="dn-hero grid items-center gap-8 lg:-mt-2 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-5 lg:col-span-7">
          <h1 className="title-hero text-balance">
            {t("hero.titlePrefix")} <span className="text-brandc">{t("hero.titleHighlight")}</span>
          </h1>
          <p className="dn-lead max-w-[54ch] text-lg leading-relaxed text-description lg:text-xl lg:leading-relaxed">
            {t("hero.subtitle")}
          </p>
          <div className="max-w-2xl">
            <SearchBox size="lg" placeholder={t("hero.searchPlaceholder")} />
          </div>
          <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium text-muted-foreground">
            {[
              { icon: Zap, label: t("hero.fastSecure") },
              { icon: ShieldCheck, label: t("hero.freeToStart") },
              { icon: Globe, label: t("hero.worksEverywhere") },
            ].map(({ icon, label }) => (
              <li key={label} className="inline-flex items-center gap-2">
                <AppIcon icon={icon} size="sm" className="text-brandc" /> {label}
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden sm:block lg:col-span-5">
          <HeroArt label={t("hero.imageAlt")} />
        </div>
      </section>

      <Suspense fallback={<HomeSectionSkeleton categories />}>
        <HomeCategories firstPage={firstPage} locale={locale} t={t} />
      </Suspense>
      <Suspense fallback={<HomeSectionSkeleton />}>
        <HomePopular />
      </Suspense>
      <Suspense fallback={null}>
        <HomeAd />
      </Suspense>
      <Suspense fallback={<HomeSectionSkeleton />}>
        <HomeExplorer firstPage={firstPage} />
      </Suspense>
    </div>
  );
}

export function HomeSectionSkeleton({ categories = false }: { categories?: boolean }) {
  return (
    <section className="space-y-4" aria-busy="true">
      <AppSkeleton className="h-7 w-48 rounded-lg" />
      {categories ? <CategoryGridSkeleton count={6} /> : <ToolGridSkeleton count={12} />}
    </section>
  );
}

type CatalogProps = {
  firstPage: Promise<Awaited<ReturnType<typeof categoryServerService.getToolsPage>> | undefined>;
};

async function HomeCategories({ firstPage, locale, t }: CatalogProps & Awaited<ReturnType<typeof getT>>) {
  const [tree, page] = await Promise.all([categoryServerService.getTree().catch((): CategoryNode[] => []), firstPage]);
  if (!tree.length) return null;
  const numbers = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US");
  return (
    <FadeIn delay={0.05}>
      <PageSection
        title={t("home.browseCategories")}
        description={t("home.categorySummary", {
          categories: numbers.format(tree.length),
          // distinct tools: some are listed in two categories, so adding the category counts would count them twice
          tools: numbers.format(page?.totalElements ?? tree.reduce((n, c) => n + c.implementedTools, 0)),
        })}
      >
        <CategoryGrid categories={tree} emptyTitle={t("category.noCategories")} />
      </PageSection>
    </FadeIn>
  );
}

async function HomePopular() {
  const popular = await categoryServerService.getPopularTools(40).catch(() => []);
  return (
    <FadeIn delay={0.05}>
      <PopularTools fallback={popular} limit={12} varied />
    </FadeIn>
  );
}

async function HomeAd() {
  const settings = await categoryServerService.getPublicSettings();
  return (
    <AdSlot
      enabled={settings["ads.enabled"] === "true"}
      slotId={settings["ads.slot.inline"] || settings["ads.slot.header"]}
      placement="inline"
    />
  );
}

async function HomeExplorer({ firstPage }: CatalogProps) {
  return <ToolsExplorer embedded initialData={await firstPage} />;
}
