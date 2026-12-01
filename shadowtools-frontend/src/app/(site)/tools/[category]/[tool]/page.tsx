/* Tool detail page with workspace, how-to steps, FAQ, and related tools. */
import type { Metadata } from "next";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { ToolCard } from "@/components/site/tool-card";
import { AppBadge, AppLink } from "@/components/custom";
import { FavoriteToolButton } from "@/components/site/favorite-tool-button";
import { AdSlot } from "@/components/site/ad-slot";
import { ROUTES } from "@/constants/app-routes/routes";
import { getT } from "@/i18n/server";
import { serverGet, serverGetOptional } from "@/lib/api-server";
import { SITE_NAME, absoluteUrl, breadcrumbLd, clip, faqLd, softwareLd } from "@/lib/site";
import { BlogSummary, Paged, ToolDetail } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend

interface Params { params: Promise<{ category: string; tool: string }> }

const isLive = (s: string) => s === "IMPLEMENTED" || s === "TESTED" || s === "READY";

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { category, tool } = await params;
  const d = await serverGet<ToolDetail>(`/api/v1/public/tools/${category}/${tool}`);
  const path = `/tools/${category}/${tool}`;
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

export default async function ToolPage({ params }: Params) {
  const { category, tool: toolSlug } = await params;
  const { t } = await getT();
  const d = await serverGet<ToolDetail>(`/api/v1/public/tools/${category}/${toolSlug}`);
  const [posts, settings] = await Promise.all([
    serverGet<Paged<BlogSummary>>(`/api/v1/public/blog?tool=${toolSlug}&pageSize=3`),
    serverGetOptional<Record<string, string>>("/api/v1/public/settings", {}, 120),
  ]);
  const adsEnabled = settings["ads.enabled"] === "true";
  const { tool, definition } = d;
  const path = ROUTES.PUBLIC.TOOL(tool.categorySlug, tool.slug);
  const faq = definition.faq ?? [];
  const accepted = definition.files?.accept ?? [];
  const live = isLive(tool.status);

  return (
    <div className="space-y-12">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: tool.categoryName, path: `/categories/${tool.categorySlug}` }, { name: tool.name, path }])} />
      {faq.length > 0 && live && <JsonLd data={faqLd(faq)} />}
      {live && <JsonLd data={softwareLd(tool.name, d.seoDescription || tool.shortDescription || tool.name, path, "BusinessApplication")} />}

      <div className="space-y-4">
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: tool.categoryName, href: `/categories/${tool.categorySlug}` }, { name: tool.name }]} />
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{tool.name}</h1>
            {!live && <AppBadge variant="outline">{tool.status === "BLOCKED" ? "Unavailable" : "Coming soon"}</AppBadge>}
            <div className="ml-auto"><FavoriteToolButton toolId={tool.id} /></div>
          </div>
          {tool.shortDescription && <p className="max-w-3xl text-lg text-muted-foreground">{tool.shortDescription}</p>}
        </header>
      </div>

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

      {posts.content.length > 0 && (
        <section aria-labelledby="articles" className="space-y-4">
          <h2 id="articles" className="text-2xl font-semibold">{t("tool.articles")}</h2>
          <ul className="space-y-2">{posts.content.map((p) => <li key={p.id}><AppLink href={ROUTES.PUBLIC.POST(p.slug)} className="text-primary hover:underline">{p.title}</AppLink></li>)}</ul>
        </section>
      )}
    </div>
  );
}
