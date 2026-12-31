/* Categories index: every category with its subcategories as cards, searchable, with breadcrumbs. */
"use client";

import { useMemo, useState } from "react";
import { AppLink } from "@/components/custom/app-link";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { CategoryIconBadge } from "@/components/site/category-icon";
import { EmptyState } from "@/components/site/empty-state";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { filterTree } from "@/lib/category-path";
import { ChildGrid } from "./node-overview";
import type { CategoryNode } from "@/features/categories";

/** The /categories screen body. */
export function CategoryBrowser({ tree, totalTools }: { tree: readonly CategoryNode[]; totalTools?: number }) {
  const { t, locale } = useOptionalI18n();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => filterTree(tree, query), [tree, query]);
  const numbers = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US");
  return (
    <div className="dn-stack space-y-10">
      <Breadcrumbs
        label={t("category.breadcrumb")}
        items={[
          { name: t("nav.home"), href: "/" },
          { name: t("nav.categories"), href: ROUTES.PUBLIC.CATEGORIES },
        ]}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="title-page">{t("nav.categories")}</h1>
          <p className="mt-1 text-muted-foreground">
            {t("category.indexSummary", {
              categories: numbers.format(tree.length),
              // distinct tools, the /tools rule: a tool listed in two categories counts once
              tools: numbers.format(totalTools ?? tree.reduce((n, c) => n + c.implementedTools, 0)),
            })}
          </p>
        </div>
        <div className="sm:w-80">
          <AppSearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery("")}
            clearLabel={t("category.clearSearch")}
            placeholder={t("category.searchCategories")}
            aria-label={t("category.searchCategories")}
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState variant="search" title={t("category.noCategoryFound")} />
      ) : (
        shown.map((c) => (
          <section key={c.id} aria-labelledby={`cat-${c.slug}`} data-testid={`category-${c.slug}`} className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <CategoryIconBadge
                  name={c.icon}
                  path={c.path || c.slug}
                  className="grid size-12 shrink-0 place-items-center rounded-2xl"
                  iconClassName="size-6"
                />
                <div className="min-w-0">
                  <h2 id={`cat-${c.slug}`} className="title-section break-words">
                    {c.name}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {c.implementedTools === 1
                      ? t("category.toolCountOne")
                      : t("category.toolCount", { count: numbers.format(c.implementedTools) })}
                  </p>
                </div>
              </div>
              <AppLink
                href={ROUTES.PUBLIC.CATEGORY(c.path)}
                className="flex min-h-11 shrink-0 items-center text-sm font-medium text-link hover:underline"
              >
                {t("common.viewAll")}
              </AppLink>
            </div>
            <ChildGrid nodes={c.children} />
          </section>
        ))
      )}
    </div>
  );
}
