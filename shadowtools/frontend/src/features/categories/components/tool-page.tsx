/* Shared tool detail page with workspace, how-to steps, FAQ, and related tools. */
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { FreeApiScreen as FreeApi } from "@/features/free-api";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { ToolOpenTracker } from "@/workspace/tracking/tool-open-tracker";
import { JsonLd } from "@/components/site/json-ld";
import { ToolCard } from "@/components/site/tool-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { AppBadge, AppLink } from "@/components/custom";
import { pick, ToolContentPayload, ToolDetailsSection } from "@/features/categories/components/tool-details-section";
import { toolVisual } from "@/lib/tool-visual";
import { ScrollToTop } from "@/components/site/scroll-to-top";
import { FavoriteToolButton } from "@/components/site/favorite-tool-button";
import { AdSlot } from "@/components/site/ad-slot";
import { ToolFeedbackSection } from "@/features/feedback/components/tool-feedback-section";
import { ROUTES } from "@/constants/app-routes/routes";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import { getT } from "@/i18n/server";
import { serverGet, serverGetOptional, serverPost } from "@/lib/api-server";
import { SITE_NAME, absoluteUrl, breadcrumbLd, clip, faqLd, softwareLd } from "@/lib/site";
import type { Paged, ToolDetail, ToolSummary } from "@/features/categories";
import { toolBackPath } from "@/lib/category-path";

const VALID_SLUG = /^[a-z0-9-]+$/;
const isLive = (s: string) => s === "IMPLEMENTED" || s === "TESTED" || s === "READY";

/** /tools/{category}/{tool} is an old long URL: it redirects (308) to the short /{tool}, which is the canonical page. */
export async function toolMetadata(category: string | undefined, tool: string): Promise<Metadata> {
  if (!VALID_SLUG.test(tool) || (category && !VALID_SLUG.test(category))) notFound();
  if (category) permanentRedirect(ROUTES.PUBLIC.TOOL(tool));
  const d = await serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(tool));
  const path = ROUTES.PUBLIC.TOOL(tool);
  const title = (d.seoTitle || `${d.tool.name} Online`).replace(/\s*\|\s*ShadowTools$/i, "");
  const description = clip(d.seoDescription || d.tool.shortDescription, 158);
  return {
    title,
    description,
    alternates: { canonical: path },
    // Only working tools are indexed; planned / blocked tool pages stay browsable but out of search results.
    robots: isLive(d.tool.status) ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { type: "website", title: `${title} | ${SITE_NAME}`, description, url: absoluteUrl(path), siteName: SITE_NAME },
    twitter: { card: "summary", title: `${title} | ${SITE_NAME}`, description },
  };
}

/** Tools of one subcategory for the "more tools" row; an API failure just hides the row. */
async function sameSubcategory(subcategorySlug: string): Promise<ToolSummary[]> {
  try {
    return (await serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { subcategorySlug, pageSize: 9 })).content;
  } catch {
    return [];
  }
}

/** Public tool page (server component). */
export async function ToolPageView({ category, toolSlug }: { category?: string; toolSlug: string }) {
  if (!VALID_SLUG.test(toolSlug) || (category && !VALID_SLUG.test(category))) notFound();
  if (category) permanentRedirect(ROUTES.PUBLIC.TOOL(toolSlug));
  const { t, locale } = await getT();
  const [d, content, settings] = await Promise.all([
    serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(toolSlug)),
    serverGetOptional<ToolContentPayload>(`/api/v1/public/tools/${toolSlug}/content`, { sections: [], faqs: [] }, 60),
    serverGetOptional<Record<string, string>>("/api/v1/public/settings", {}, 120),
  ]);
  const adsEnabled = settings["ads.enabled"] === "true";
  const { tool, definition } = d;
  const path = ROUTES.PUBLIC.TOOL(tool.slug);
  // Same FAQ the guide card shows (straight from the database), so the FAQPage JSON-LD always matches the visible content and language.
  const stripTags = (h: string) =>
    h
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const faq = (content.faqs ?? [])
    .filter((f) => f.active !== false)
    .map((f) => ({
      q: pick(locale === "kh", f.questionKh, f.questionEn),
      a: stripTags(pick(locale === "kh", f.answerHtmlKh, f.answerHtmlEn)),
    }))
    .filter((f) => f.q && f.a);
  const live = isLive(tool.status);
  const visual = toolVisual(tool.slug);
  const trail = d.breadcrumbs?.length
    ? d.breadcrumbs.map((c) => ({ name: c.name, href: ROUTES.PUBLIC.CATEGORY(c.path) }))
    : tool.categorySlug
      ? [{ name: tool.categoryName, href: ROUTES.PUBLIC.CATEGORY(toolBackPath(tool)) }]
      : [];
  const backHref = trail.length ? trail[trail.length - 1].href : ROUTES.PUBLIC.TOOLS;
  const backLabel = trail.length ? trail[trail.length - 1].name : t("nav.tools");
  const crumbs = [
    { name: t("nav.home"), href: "/" },
    { name: t("nav.categories"), href: ROUTES.PUBLIC.CATEGORIES },
    ...trail,
    { name: tool.name, href: path },
  ];
  // Tools of the same subcategory fill the "related" row when the tool has no curated related list.
  const siblings =
    d.related.length === 0 && tool.subcategorySlug
      ? (await sameSubcategory(tool.subcategorySlug)).filter((r) => r.slug !== tool.slug).slice(0, 8)
      : [];
  const related = d.related.length > 0 ? d.related : siblings;

  return (
    <div className="space-y-5 sm:space-y-6">
      <ScrollToTop />
      <JsonLd data={breadcrumbLd(crumbs.map((c) => ({ name: c.name, path: c.href })))} />
      {faq.length > 0 && live && <JsonLd data={faqLd(faq)} />}
      {live && <JsonLd data={softwareLd(tool.name, d.seoDescription || tool.shortDescription || tool.name, path, "BusinessApplication")} />}

      <Breadcrumbs items={crumbs} label={t("category.breadcrumb")} />

      <header className="shadow-2xs flex items-center gap-2.5 rounded-2xl border border-border bg-card px-2.5 py-2 sm:gap-4 sm:px-4 sm:py-3">
        <AppLink
          href={backHref}
          title={backLabel}
          aria-label={backLabel}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-0 rounded-full border border-border px-0 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:w-auto sm:gap-1.5 sm:px-3"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{backLabel}</span>
        </AppLink>
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white sm:h-10 sm:w-10"
          style={{ background: visual.gradient, boxShadow: visual.glow }}
          aria-hidden="true"
        >
          <visual.Icon className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:gap-x-2.5 sm:gap-y-1">
            <h1 className="truncate text-sm font-bold leading-snug tracking-tight text-foreground sm:text-xl">{tool.name}</h1>
            {!live && (
              <AppBadge variant="outline">{tool.status === "BLOCKED" ? t("tool.unavailableBadge") : t("tool.comingSoonBadge")}</AppBadge>
            )}
          </div>
          {tool.shortDescription && (
            <p className="line-clamp-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">{tool.shortDescription}</p>
          )}
        </div>
        <FavoriteToolButton tool={tool} compact />
      </header>

      <ToolOpenTracker slug={tool.slug} name={tool.name} enabled={tool.subcategorySlug !== "security-tools"} />
      {tool.slug === "free-api" ? <FreeApi tab="" kh={locale === "kh"} /> : <ToolWorkspace detail={d} content={content} />}

      <AdSlot enabled={adsEnabled} slotId={settings["ads.slot.sidebar"]} placement="inline" />

      <ToolDetailsSection locale={locale} definition={definition} content={content} />

      <ToolFeedbackSection toolSlug={tool.slug} toolName={tool.name} />

      {related.length > 0 && (
        <section aria-labelledby="related" className="space-y-4">
          <h2 id="related" className="text-2xl font-semibold">
            {t("tool.related")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((r) => (
              <ToolCard key={r.id} tool={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
