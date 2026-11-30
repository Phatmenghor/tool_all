import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Flame, Globe, Lock, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchBox } from "@/components/site/search-box";
import { ToolCard } from "@/components/site/tool-card";
import { CategoryCard } from "@/components/site/category-card";
import { JsonLd } from "@/components/site/json-ld";
import { ROUTES } from "@/constants/app-routes/routes";
import { getT } from "@/i18n/server";
import { serverGet } from "@/lib/api-server";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { CategorySummary, ToolSummary } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} — All-in-One Online Tools` },
  description: "Fast, private online PDF and productivity tools. Merge, split, compress, convert and edit documents online.",
  alternates: { canonical: "/" },
};

function Section({ title, icon, href, linkLabel, children }: { title: string; icon?: React.ReactNode; href?: string; linkLabel?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4" aria-label={title}>
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
          {icon}
          <span>{title}</span>
        </h2>
        {href && (
          <Link href={href} className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card px-3.5 py-1.5 text-xs font-medium text-foreground shadow-sm transition hover:border-blue-500/40 hover:text-blue-600">
            <span>{linkLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default async function HomePage() {
  const { t } = await getT();
  const [categories, popular, recent, featured] = await Promise.all([
    serverGet<CategorySummary[]>("/api/v1/public/categories"),
    serverGet<ToolSummary[]>("/api/v1/public/tools/popular?limit=8"),
    serverGet<ToolSummary[]>("/api/v1/public/tools/recent?limit=8"),
    serverGet<ToolSummary[]>("/api/v1/public/tools/featured?limit=4"),
  ]);
  const active = categories.find((c) => c.status === "ACTIVE");
  const totalPlanned = categories.reduce((s, c) => s + c.plannedTools, 0);

  return (
    <div className="apple-fade-in space-y-12">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: SITE_URL, potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/search?q={query}`, "query-input": "required name=query" } }} />

      {/* Apple-inspired Hero Section */}
      <section className="overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-slate-50 via-blue-50/70 to-violet-50/70 p-6 shadow-sm dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/50 sm:p-10 lg:p-12">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/20 bg-violet-500/10 px-3.5 py-1 text-xs font-medium text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              {totalPlanned} Planned Tools · {active?.implementedTools ?? 25} PDF Tools Ready Today
            </span>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              All-in-One{" "}
              <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
                Online Tools
              </span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {t("hero.subtitle")}
            </p>
            <div className="max-w-xl">
              <SearchBox size="lg" placeholder={t("hero.searchPlaceholder")} />
            </div>
            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Zap className="h-4 w-4 text-blue-600" /> Fast &amp; Secure</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-blue-600" /> 100% Free</span>
              <span className="inline-flex items-center gap-1.5"><Globe className="h-4 w-4 text-blue-600" /> Works Everywhere</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-md overflow-hidden rounded-3xl border border-white/60 bg-white/60 shadow-lg dark:border-white/10 dark:bg-slate-900/60">
              <Image
                src="/images/hero-tools.jpg"
                alt="ShadowTools 3D floating tool icons"
                width={800}
                height={600}
                priority
                className="h-auto w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Browse Categories */}
      <div className="rounded-3xl border border-border/60 bg-card/70 p-6 shadow-sm sm:p-8">
        <Section title={t("home.categories")} href={ROUTES.PUBLIC.CATEGORIES} linkLabel="View All">
          <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {categories.map((c) => <CategoryCard key={c.id} category={c} />)}
          </div>
        </Section>
      </div>

      {/* Popular Tools */}
      <Section
        title={t("home.popular")}
        icon={<Flame className="h-5 w-5 text-orange-500" />}
        href={ROUTES.PUBLIC.POPULAR}
        linkLabel="View All"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {popular.map((x) => <ToolCard key={x.id} tool={x} />)}
        </div>
      </Section>

      {/* Featured Tools */}
      {featured.length > 0 && (
        <Section title={t("home.featured")} href={ROUTES.PUBLIC.TOOLS} linkLabel="All Tools">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((x) => <ToolCard key={x.id} tool={x} />)}
          </div>
        </Section>
      )}

      {/* Recently Added Tools */}
      <Section title={t("home.recent")} href={ROUTES.PUBLIC.RECENT} linkLabel="View All">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {recent.map((x) => <ToolCard key={x.id} tool={x} />)}
        </div>
      </Section>

      {/* Private & Reliable Strip */}
      <section className="rounded-3xl border border-border/60 bg-muted/40 p-6 sm:p-8" aria-label={t("home.whyTitle")}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{t("home.whyTitle")}</h2>
          <Button asChild variant="outline" className="rounded-full">
            <Link href={ROUTES.PUBLIC.TOOLS}>{t("hero.browse")}</Link>
          </Button>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Lock, title: "Private by design", text: "Files are validated by signature, processed in isolation, and deleted automatically shortly after completion." },
            { icon: ShieldCheck, title: "Honest engineering", text: "Every working tool runs real backend/Python processing — planned tools are clearly labeled without fake results." },
            { icon: Zap, title: "Built for speed", text: "Redis-cached catalog discovery and clean server-side pagination keep every page fast on desktop, tablet, and mobile." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="space-y-2 rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
              <Icon className="h-5 w-5 text-blue-600" aria-hidden="true" />
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
