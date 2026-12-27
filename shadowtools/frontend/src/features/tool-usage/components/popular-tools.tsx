"use client";

/* PopularTools / TrendingTools: the most opened tools from real (non-test) usage, as a home-page section.
 * The usage API names tools in English; the card uses the localized tool from the list the page already has, or looks it up by slug. With no usage yet the popular section shows the page's own fallback list; the trending section hides. */
import { useEffect, useMemo, useState } from "react";
import { Flame, TrendingUp } from "lucide-react";
import { PageSection } from "@/components/site/page-section";
import { ToolCard } from "@/components/site/tool-card";
import { ToolGrid } from "@/components/site/tool-grid";
import { AppIcon } from "@/components/custom/app-icon";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolSummary } from "@/features/categories";
import { fetchPopularTools, fetchTrendingTools } from "@/features/tool-usage/store/thunks/tool-usage-thunks";
import type { PopularToolItem } from "@/features/tool-usage/store/models/response/tool-usage-response";
import { searchPublicTools } from "@/features/categories/services/public-category.service";

/** Props of PopularTools. */
export interface PopularToolsProps {
  variant?: "popular" | "trending";
  /** Tools the page already loaded: used to localize names and descriptions. */
  tools?: ToolSummary[];
  /** Shown by the popular section while there is no usage data. */
  fallback?: ToolSummary[];
  days?: number;
  limit?: number;
  title?: string;
  href?: string;
  linkLabel?: string;
}

const growth = (g: number | null) => (g == null ? null : `${g > 0 ? "+" : ""}${Math.round(g)}%`);

/** A card-ready tool for a usage item that no loaded list knows (English name from the usage API). */
const synth = (p: PopularToolItem): ToolSummary => ({
  id: p.slug,
  code: p.slug,
  name: p.name,
  slug: p.slug,
  categorySlug: p.categorySlug ?? "",
  categoryName: "",
  status: "READY" as ToolSummary["status"],
  usable: true,
});

/** Most used tools, from real usage with a fallback list. */
export function PopularTools({
  variant = "popular",
  tools = [],
  fallback = [],
  days = 30,
  limit = 8,
  title,
  href,
  linkLabel,
}: PopularToolsProps) {
  const { t, locale } = useOptionalI18n();
  const [items, setItems] = useState<PopularToolItem[] | null>(null);
  const [found, setFound] = useState<Record<string, ToolSummary>>({});

  useEffect(() => {
    let live = true;
    (variant === "trending" ? fetchTrendingTools : fetchPopularTools)({ days, limit }).then((r) => live && setItems(r));
    return () => {
      live = false;
    };
  }, [variant, days, limit]);

  const known = useMemo(() => new Map([...fallback, ...tools].map((x) => [x.slug, x])), [fallback, tools]);

  // a tool no loaded list has is looked up by slug (in the page language), so every card has its localized name and description
  useEffect(() => {
    if (!items) return;
    const missing = items.filter((p) => !known.has(p.slug) && !found[p.slug]);
    if (!missing.length) return;
    let live = true;
    Promise.all(
      missing.map((p) =>
        searchPublicTools({ search: p.slug, pageNo: 1, pageSize: 5 }, locale)
          .then((r) => r?.content.find((x) => x.slug === p.slug))
          .catch(() => undefined),
      ),
    ).then((rs) => {
      // Only update when something was found: a new, unchanged object would re-run this effect and repeat the lookup for ever.
      const hits = rs.filter(Boolean).map((x) => [x!.slug, x!]);
      if (live && hits.length) setFound((f) => ({ ...f, ...Object.fromEntries(hits) }));
    });
    return () => {
      live = false;
    };
  }, [items, locale, known, found]);

  const trending = variant === "trending";
  const icon = trending ? TrendingUp : Flame;
  const heading = title ?? t(trending ? "home.trendingTitle" : "home.popular");

  // until usage data arrives (and when there is none) the popular section shows the page's own list, so nothing jumps; trending hides
  if (items === null || items.length === 0) {
    if (trending || fallback.length === 0) return null;
    return (
      <PageSection title={heading} icon={<AppIcon icon={icon} size="md" className="text-warning" />} href={href} linkLabel={linkLabel}>
        <ToolGrid tools={fallback} />
      </PageSection>
    );
  }

  return (
    <PageSection title={heading} icon={<AppIcon icon={icon} size="md" className="text-warning" />} href={href} linkLabel={linkLabel}>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid={`${variant}-tools`}>
        {items.map((p) => (
          <li key={p.slug} className="flex flex-col gap-1.5">
            <div className="flex-1">
              <ToolCard tool={known.get(p.slug) ?? found[p.slug] ?? synth(p)} />
            </div>
            <p className="px-2 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">#{p.rank}</span> · {t("home.views", { count: p.views.toLocaleString() })}
              {trending && growth(p.growthPercent) ? (
                <span className="ml-1.5 font-semibold text-emerald-700 dark:text-emerald-400">{growth(p.growthPercent)}</span>
              ) : null}
            </p>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

/** Fastest growing tools (hidden until there is data). */
export function TrendingTools(props: Omit<PopularToolsProps, "variant">) {
  return <PopularTools {...props} variant="trending" />;
}
