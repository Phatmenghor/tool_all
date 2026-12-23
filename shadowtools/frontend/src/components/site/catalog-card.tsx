"use client";

/** Catalog card component (site area). */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CatalogIcon } from "@/components/site/catalog-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { useI18n } from "@/context/i18n-provider";
import { catalogGlow, catalogGradient } from "@/lib/catalog-tone";
import { CatalogSummary } from "@/features/catalogs";

/** Catalog card: tinted gradient surface, large icon, name, tool count and an arrow that slides in on hover. */
export function CatalogCard({ catalog }: { catalog: CatalogSummary }) {
  const { t } = useI18n();
  const n = catalog.implementedTools;
  return (
    <Link
      href={ROUTES.PUBLIC.CATALOG(catalog.slug)}
      className="group relative flex items-center gap-5 overflow-hidden rounded-3xl bg-card p-5 ring-1 ring-border/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-40"
        style={{ background: catalogGradient(catalog.slug) }}
      />
      <span
        className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-[1.4rem] text-white"
        style={{ background: catalogGradient(catalog.slug), boxShadow: catalogGlow(catalog.slug) }}
      >
        <CatalogIcon name={catalog.icon} className="h-8 w-8" />
      </span>
      <div className="relative min-w-0 flex-1">
        <h3 className="truncate text-lg font-bold leading-snug tracking-tight">{catalog.name}</h3>
        <p className="mt-0.5 inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
          {n === 1 ? t("catalog.toolCountOne") : t("catalog.toolCount", { count: n })}
        </p>
      </div>
      <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground transition-all duration-300 group-hover:translate-x-1 group-hover:bg-primary group-hover:text-primary-foreground">
        <ArrowRight className="h-4 w-4" strokeWidth={2} />
      </span>
    </Link>
  );
}
