"use client";

/** Category card component (site area). */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CategoryIconBadge } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { useI18n } from "@/context/i18n-provider";
import type { CategoryNode, CategorySummary } from "@/features/categories";

/** Category card with a coloured icon, title, what is inside, the localized tool count and an arrow. */
export function CategoryCard({ category, showChildren = true }: { category: CategorySummary | CategoryNode; showChildren?: boolean }) {
  const { t, locale } = useI18n();
  const n = category.implementedTools;
  const count = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US").format(n);
  return (
    <Link
      href={ROUTES.PUBLIC.CATEGORY(category.path || category.slug)}
      className="ui-card-link ui-card-category dn-card-cat group relative flex h-full min-h-44 flex-col gap-3 p-5 sm:min-h-[13.75rem] sm:p-7"
    >
      <div className="flex items-center justify-between gap-3">
        <CategoryIconBadge
          name={category.icon}
          path={category.path || category.slug}
          className="dn-badge grid size-14 shrink-0 place-items-center rounded-2xl sm:size-[3.75rem]"
          iconClassName="size-6 sm:size-7"
        />
        <ArrowRight
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brandc"
          strokeWidth={1.75}
        />
      </div>
      <h3 title={category.name} className="title-category-card break-words">
        {category.name}
      </h3>
      {showChildren && "children" in category && category.children.length > 0 && (
        <p className="card-desc line-clamp-2">{category.children.map((c) => c.name).join(" · ")}</p>
      )}
      <p className="mt-auto text-sm font-medium text-muted-foreground">
        {n === 1 ? t("category.toolCountOne") : t("category.toolCount", { count })}
      </p>
    </Link>
  );
}
