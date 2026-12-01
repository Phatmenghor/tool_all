/* Shared tool detail page with workspace, how-to steps, FAQ, and related tools. */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { JsonLd } from "@/components/site/json-ld";
import { ToolCard } from "@/components/site/tool-card";
import { AppBadge } from "@/components/custom";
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
  const { t } = await getT();
  const d = await serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(toolSlug));
  if (category && d.tool.categorySlug !== category) notFound();
  const settings = await serverGetOptional<Record<string, string>>("/api/v1/public/settings", {}, 120);
  const adsEnabled = settings["ads.enabled"] === "true";
  const { tool, definition } = d;
  const path = ROUTES.PUBLIC.TOOL(tool.slug);
  const faq = definition.faq ?? [];
  const accepted = definition.files?.accept ?? [];
  const live = isLive(tool.status);
  const visual = toolVisual(tool.slug);

  return (
    <div className="space-y-8">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: tool.categoryName, path: ROUTES.PUBLIC.CATEGORY(tool.categorySlug) }, { name: tool.name, path }])} />
      {faq.length > 0 && live && <JsonLd data={faqLd(faq)} />}
      {live && <JsonLd data={softwareLd(tool.name, d.seoDescription || tool.shortDescription || tool.name, path, "BusinessApplication")} />}

      <header className="flex flex-wrap items-start gap-4 sm:gap-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white sm:h-16 sm:w-16" style={{ background: visual.gradient, boxShadow: visual.glow }}>
          <visual.Icon className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{tool.name}</h1>
            {!live && <AppBadge variant="outline">{tool.status === "BLOCKED" ? "Unavailable" : "Coming soon"}</AppBadge>}
          </div>
          <p className="text-sm font-medium text-primary">{tool.categoryName}</p>
          {tool.shortDescription && <p className="max-w-3xl text-base text-muted-foreground">{tool.shortDescription}</p>}
        </div>
        <FavoriteToolButton toolId={tool.id} />
      </header>

      <ToolWorkspace detail={d} />

      <AdSlot enabled={adsEnabled} slotId={settings["ads.slot.sidebar"]} placement="inline" />

      {definition.howTo && definition.howTo.length > 0 && (
        <section aria-labelledby="howto" className="max-w-3xl space-y-3">
          <h2 id="howto" className="text-2xl font-semibold">{t("tool.howTo")}</h2>
          <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">{definition.howTo.map((s) => <li key={s}>{s}</li>)}</ol>
        </section>
      )}

      {accepted.length > 0 && (
        <section aria-labelledby="specs" className="space-y-2">
          <h2 id="specs" className="text-xl font-semibold">{t("tool.formats")}</h2>
          <p className="text-sm text-muted-foreground">{accepted.join(", ")}{definition.output ? ` → ${definition.output.replace("|", " or ").toUpperCase()}` : ""}</p>
        </section>
      )}

      {(d.limitations || definition.requires) && (
        <section aria-labelledby="limits" className="max-w-3xl space-y-2 rounded-xl border bg-muted/40 p-5">
          <h2 id="limits" className="text-xl font-semibold">{t("tool.limitations")}</h2>
          {d.limitations && <p className="text-sm text-muted-foreground">{d.limitations}</p>}
        </section>
      )}

      {faq.length > 0 && (
        <section aria-labelledby="faq" className="max-w-3xl space-y-3">
          <h2 id="faq" className="text-2xl font-semibold">{t("tool.faq")}</h2>
          <div className="divide-y rounded-xl border">
            {faq.map((f) => (
              <details key={f.q} className="group p-4">
                <summary className="cursor-pointer list-none font-medium marker:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">{f.q}</summary>
                <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {d.related.length > 0 && (
        <section aria-labelledby="related" className="space-y-4">
          <h2 id="related" className="text-2xl font-semibold">{t("tool.related")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{d.related.map((r) => <ToolCard key={r.id} tool={r} />)}</div>
        </section>
      )}

    </div>
  );
}
