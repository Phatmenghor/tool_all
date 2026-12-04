/* Shared tool detail page with workspace, how-to steps, FAQ, and related tools. */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { JsonLd } from "@/components/site/json-ld";
import { ToolCard } from "@/components/site/tool-card";
import { AppBadge, AppLink } from "@/components/custom";
import { ToolContentPayload, ToolDetailsSection } from "@/components/site/tool-details-section";
import { toolVisual } from "@/lib/tool-visual";
import { FavoriteToolButton } from "@/components/site/favorite-tool-button";
import { AdSlot } from "@/components/site/ad-slot";
import { ROUTES } from "@/constants/app-routes/routes";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import { getT } from "@/i18n/server";
import { serverGet, serverGetOptional } from "@/lib/api-server";
import { SITE_NAME, absoluteUrl, breadcrumbLd, clip, faqLd, softwareLd } from "@/lib/site";
import { ToolDetail } from "@/types/catalog";



const isLive = (s: string) => s === "IMPLEMENTED" || s === "TESTED" || s === "READY";

/** `category` is optional: /tools/{tool} and /tools/{category}/{tool} show the same page; the canonical URL is always the short /{tool}. */
export async function toolMetadata(category: string | undefined, tool: string): Promise<Metadata> {
  const d = await serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(tool));
  if (category && d.tool.categorySlug !== category) notFound();
  const path = ROUTES.PUBLIC.TOOL(tool);
  const title = (d.seoTitle || `${d.tool.name} Online`).replace(/\s*\|\s*ShadowTools$/i, "");
  const description = clip(d.seoDescription || d.tool.shortDescription, 158);
  return {
    title,
    description,
    keywords: d.keywords?.split(",").map((k) => k.trim()),
    alternates: { canonical: path },
    // Only working tools are indexed; planned / blocked tool pages stay browsable but out of search results.
    robots: isLive(d.tool.status) ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { type: "website", title: `${title} | ${SITE_NAME}`, description, url: absoluteUrl(path), siteName: SITE_NAME },
    twitter: { card: "summary", title: `${title} | ${SITE_NAME}`, description },
  };
}

export async function ToolPageView({ category, toolSlug }: { category?: string; toolSlug: string }) {
  const { t, locale } = await getT();
  const [d, content, settings] = await Promise.all([
    serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(toolSlug)),
    serverGetOptional<ToolContentPayload>(`/api/v1/public/tools/${toolSlug}/content`, { sections: [], faqs: [] }, 60),
    serverGetOptional<Record<string, string>>("/api/v1/public/settings", {}, 120),
  ]);
  if (category && d.tool.categorySlug !== category) notFound();
  const adsEnabled = settings["ads.enabled"] === "true";
  const { tool, definition } = d;
  const path = ROUTES.PUBLIC.TOOL(tool.slug);
  const faq = definition.faq ?? [];
  const live = isLive(tool.status);
  const visual = toolVisual(tool.slug);

  return (
    <div className="space-y-8">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: tool.categoryName, path: ROUTES.PUBLIC.CATEGORY(tool.categorySlug) }, { name: tool.name, path }])} />
      {faq.length > 0 && live && <JsonLd data={faqLd(faq)} />}
      {live && <JsonLd data={softwareLd(tool.name, d.seoDescription || tool.shortDescription || tool.name, path, "BusinessApplication")} />}

      <header className="rounded-2xl border border-border bg-card p-5 shadow-2xs sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <AppLink
            href={ROUTES.PUBLIC.TOOLS}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("nav.tools")}</span>
          </AppLink>
          <FavoriteToolButton toolId={tool.id} />
        </div>

        <div className="flex items-start gap-4">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white sm:h-14 sm:w-14"
            style={{ background: visual.gradient, boxShadow: visual.glow }}
          >
            <visual.Icon className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">{tool.name}</h1>
              {!live && <AppBadge variant="outline">{tool.status === "BLOCKED" ? "Unavailable" : "Coming soon"}</AppBadge>}
            </div>
            {tool.shortDescription && (
              <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {tool.shortDescription}
              </p>
            )}
          </div>
        </div>
      </header>

      <ToolWorkspace detail={d} />

      <AdSlot enabled={adsEnabled} slotId={settings["ads.slot.sidebar"]} placement="inline" />

      <ToolDetailsSection
        locale={locale}
        limitations={d.limitations}
        definition={definition}
        content={content}
        labels={{
          howTo: t("tool.howTo"),
          formats: t("tool.formats"),
          limitations: t("tool.limitations"),
          faq: t("tool.faq"),
        }}
      />

      {d.related.length > 0 && (
        <section aria-labelledby="related" className="space-y-4">
          <h2 id="related" className="text-2xl font-semibold">{t("tool.related")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{d.related.map((r) => <ToolCard key={r.id} tool={r} />)}</div>
        </section>
      )}

    </div>
  );
}
