/* Home screen: hero, browse by category, popular tools and all tools (server component). */
import { Globe, ShieldCheck, Zap } from "lucide-react";
import { AdSlot, AppIcon, FadeIn, PageSection, SearchBox } from "@/components/custom";
import { HeroArt } from "@/components/site/hero-art";
import { JsonLd } from "@/components/site/json-ld";
import { PopularTools } from "@/features/tool-usage/components/popular-tools";
import { getT } from "@/i18n/server";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { CategoryGrid } from "@/components/site/category-grid";
import { categoryServerService } from "@/features/categories/categories.service";
import { ToolsExplorer } from "@/features/categories/components/tools-explorer";
import { BATCH_SIZE } from "@/lib/list-batch";

/** The public home page content. */
export async function HomeScreen() {
  const { t, locale } = await getT();
  const { tree, popular, firstPage, settings } = await categoryServerService.getHomePageData(BATCH_SIZE);
  const adsEnabled = settings["ads.enabled"] === "true";
  const numbers = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US");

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

      {/* Every category with its subcategories; totals count top-level categories only */}
      {tree.length > 0 && (
        <FadeIn delay={0.05}>
          <PageSection
            title={t("home.browseCategories")}
            description={t("home.categorySummary", {
              categories: numbers.format(tree.length),
              // distinct tools: some are listed in two categories, so adding the category counts would count them twice
              tools: numbers.format(firstPage?.totalElements ?? tree.reduce((n, c) => n + c.implementedTools, 0)),
            })}
          >
            <CategoryGrid categories={tree} emptyTitle={t("category.noCategories")} />
          </PageSection>
        </FadeIn>
      )}

      {/* Popular Tools: ranked by real usage, topped up from the catalog's popular list, mixed across families */}
      <FadeIn delay={0.05}>
        <PopularTools fallback={popular} limit={12} varied />
      </FadeIn>

      {/* Future Inline Ad Placement */}
      <AdSlot enabled={adsEnabled} slotId={settings["ads.slot.inline"] || settings["ads.slot.header"]} placement="inline" />

      {/* All tools: the /tools explorer (search, category filter, infinite scroll), first batch rendered by the server */}
      <ToolsExplorer embedded initialData={firstPage} />
    </div>
  );
}
