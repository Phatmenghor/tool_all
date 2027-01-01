"use client";

/* PopularTools: the most opened tools from real (non-test) usage, as a home-page section.
 * The usage API names tools in English; the card uses the localized tool from the list the page already has, or looks the rest up by slug in one request. With no usage yet the section shows the page's own fallback list. */
import { useEffect, useMemo, useState } from "react";
import { Flame } from "lucide-react";
import { PageSection } from "@/components/site/page-section";
import { ToolCard } from "@/components/site/tool-card";
import { ToolGrid } from "@/components/site/tool-grid";
import { AppIcon } from "@/components/custom/app-icon";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolSummary } from "@/features/categories";
import { fetchPopularTools } from "@/features/tool-usage/store/thunks/tool-usage-thunks";
import type { PopularToolItem } from "@/features/tool-usage/store/models/response/tool-usage-response";
import { searchPublicTools } from "@/features/categories/services/public-category.service";

type RankedSlug = Pick<PopularToolItem, "slug" | "name" | "categorySlug">;

/** Ranked list without duplicates, limited per name family (first slug word) and per category so one group cannot fill it.
 * Caps relax only when the data is too narrow to reach `min`. */
export function diversify<T extends { slug: string; categorySlug?: string | null }>(list: T[], max: number, min = Math.min(8, max)): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  const families = new Map<string, number>();
  const categories = new Map<string, number>();
  const passes = [
    { family: 2, category: 3, upTo: max },
    { family: 3, category: max, upTo: max },
    { family: max, category: max, upTo: min },
  ];
  for (const pass of passes) {
    for (const x of list) {
      const family = x.slug.split("-")[0];
      const category = x.categorySlug ?? "";
      const inFamily = families.get(family) ?? 0;
      const inCategory = categories.get(category) ?? 0;
      if (out.length >= pass.upTo || seen.has(x.slug) || inFamily >= pass.family || (category && inCategory >= pass.category)) continue;
      out.push(x);
      seen.add(x.slug);
      families.set(family, inFamily + 1);
      categories.set(category, inCategory + 1);
    }
  }
  return out;
}

/** Props of PopularTools. */
export interface PopularToolsProps {
  /** Tools the page already loaded: used to localize names and descriptions. */
  tools?: ToolSummary[];
  /** Shown while there is no usage data. */
  fallback?: ToolSummary[];
  days?: number;
  limit?: number;
  /** Mix families: ranks a larger usage pool, limits each family, and tops up from `fallback` when usage is thin. */
  varied?: boolean;
  title?: string;
  href?: string;
  linkLabel?: string;
}

/** A card-ready tool for a usage item that no loaded list knows (English name from the usage API). */
const synth = (p: RankedSlug): ToolSummary => ({
  id: p.slug,
  code: p.slug,
  name: p.name,
  slug: p.slug,
  categorySlug: p.categorySlug ?? "",
  categoryName: "",
  status: "READY" as ToolSummary["status"],
  usable: true,
});

const NONE: ToolSummary[] = [];
/** Most slugs one lookup request accepts. */
const LOOKUP_MAX = 50;

/** Most used tools, from real usage with a fallback list. */
export function PopularTools({
  tools = NONE,
  fallback = NONE,
  days = 30,
  limit = 8,
  varied = false,
  title,
  href,
  linkLabel,
}: PopularToolsProps) {
  const { t, locale } = useOptionalI18n();
  const [items, setItems] = useState<PopularToolItem[] | null>(null);
  const [found, setFound] = useState<Record<string, ToolSummary | null>>({});

  useEffect(() => {
    let live = true;
    fetchPopularTools({ days, limit: varied ? 40 : limit }).then((r) => live && setItems(r));
    return () => {
      live = false;
    };
  }, [days, limit, varied]);

  const known = useMemo(() => new Map([...fallback, ...tools].map((x) => [x.slug, x])), [fallback, tools]);

  const picks = useMemo<RankedSlug[] | null>(
    () => (items?.length ? (varied ? diversify<RankedSlug>([...items, ...fallback], limit) : items) : null),
    [items, fallback, limit, varied],
  );

  // tools no loaded list has are looked up together by slug (in the page language), so every card has its localized name and description
  useEffect(() => {
    if (!picks) return;
    const slugs = picks
      .filter((p) => !known.has(p.slug) && found[p.slug] === undefined)
      .map((p) => p.slug)
      .slice(0, LOOKUP_MAX);
    if (!slugs.length) return;
    let live = true;
    searchPublicTools({ slugs, pageNo: 1, pageSize: slugs.length }, locale)
      .then((r) => {
        if (!live) return;
        // A slug with no public tool is stored as null: it is not asked for again, which also stops this effect repeating.
        const hits = new Map((r?.content ?? []).map((x) => [x.slug, x]));
        setFound((f) => ({ ...f, ...Object.fromEntries(slugs.map((slug) => [slug, hits.get(slug) ?? null])) }));
      })
      .catch(() => undefined); // the cards keep the English usage name
    return () => {
      live = false;
    };
  }, [picks, locale, known, found]);

  const icon = Flame;
  const heading = title ?? t("home.popular");

  // until usage data arrives (and when there is none) the section shows the page's own list, so nothing jumps
  if (picks === null) {
    if (fallback.length === 0) return null;
    return (
      <PageSection title={heading} icon={<AppIcon icon={icon} size="md" className="text-brandc" />} href={href} linkLabel={linkLabel}>
        <ToolGrid tools={varied ? diversify(fallback, limit) : fallback} />
      </PageSection>
    );
  }

  return (
    <PageSection title={heading} icon={<AppIcon icon={icon} size="md" className="text-brandc" />} href={href} linkLabel={linkLabel}>
      <ul className="ui-card-grid" data-testid="popular-tools">
        {picks.map((p) => (
          <li key={p.slug}>
            <ToolCard tool={known.get(p.slug) ?? found[p.slug] ?? synth(p)} />
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
