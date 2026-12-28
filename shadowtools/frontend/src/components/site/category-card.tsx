"use client";

/** Category card component (site area). */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CategoryIconBadge } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { useI18n } from "@/context/i18n-provider";
import type { CategoryNode, CategorySummary } from "@/features/categories";

/** Category card with an icon, title and localized tool count. */
export function CategoryCard({ category, showChildren = true }: { category: CategorySummary | CategoryNode; showChildren?: boolean }) {
  const { t, locale } = useI18n();
  const n = category.implementedTools;
  const count = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US").format(n);
  return (
    <Link
      href={ROUTES.PUBLIC.CATEGORY(category.path || category.slug)}
      className="group relative flex h-full items-start gap-3 overflow-hidden rounded-2xl border border-border bg-card p-4 transition-colors duration-200 hover:bg-muted/50 light:hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-muted"
    >
      <CategoryIconBadge
        name={category.icon}
        path={category.path || category.slug}
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground"
      />
      <div className="relative min-w-0 flex-1">
        <h3 title={category.name} className="truncate text-base font-medium leading-snug tracking-tight">
          {category.name}
        </h3>
        <p className="mt-0.5 inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
          {n === 1 ? t("category.toolCountOne") : t("category.toolCount", { count })}
        </p>
        {showChildren && "children" in category && category.children.length > 0 && (
          <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{category.children.map((c) => c.name).join(" · ")}</p>
        )}
      </div>
      <span className="relative flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors duration-200 group-hover:text-foreground">
        <ArrowRight className="h-4 w-4" strokeWidth={2} />
      </span>
    </Link>
  );
}
