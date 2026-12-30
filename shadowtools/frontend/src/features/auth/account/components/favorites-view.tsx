"use client";

/** Favorites view component (site area). */
import { useMemo, useRef, useState } from "react";
import { Heart, Search } from "lucide-react";
import { AppButton, AppGridSkeleton, AppInput, AppLink, EmptyState } from "@/components/custom";
import { BackToTop } from "@/components/site/back-to-top";
import { ChipScroller } from "@/components/site/chip-scroller";
import { InfiniteFooter, LAZY_CARDS, SkipToFooter } from "@/components/site/infinite-list";
import { ToolCard } from "@/components/site/tool-card";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useAppSelector } from "@/redux/store";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { selectAccount } from "@/features/auth/account/store/selectors/account-selectors";
import { useListMemory, useScrollToResults } from "@/hooks/use-infinite-list";
import { BATCH_SIZE } from "@/lib/list-batch";

/** Favorite tools list with search and category filter. */
export function FavoritesView({ mode = "public" }: { mode?: "public" | "account" }) {
  const { t } = useOptionalI18n();
  const { isAuthenticated } = useAuthState();
  const { favorites, favoritesLoaded } = useAppSelector(selectAccount);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const tool of favorites) {
      if (tool.categorySlug && tool.categoryName) {
        map.set(tool.categorySlug, tool.categoryName);
      }
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }));
  }, [favorites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return favorites.filter((tool) => {
      if (categoryFilter !== "ALL" && tool.categorySlug !== categoryFilter) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.slug.toLowerCase().includes(q) ||
        (tool.shortDescription ?? "").toLowerCase().includes(q)
      );
    });
  }, [favorites, query, categoryFilter]);

  // favorites are already in memory: only the rendering is progressive
  const sig = JSON.stringify([query, categoryFilter]);
  const [visible, setVisible] = useState({ sig, pages: 1 });
  const pages = visible.sig === sig ? visible.pages : 1;
  const shown = filtered.slice(0, pages * BATCH_SIZE);
  const hasMore = shown.length < filtered.length;
  const resultsRef = useRef<HTMLDivElement>(null);
  useScrollToResults(resultsRef, sig);
  useListMemory({
    sig,
    filters: { query, categoryFilter },
    pages,
    ended: false,
    ready: favoritesLoaded,
    onRestore: (saved) => {
      setQuery(saved.filters.query);
      setCategoryFilter(saved.filters.categoryFilter);
      setVisible({ sig: saved.sig, pages: saved.pages });
    },
  });

  if (mode === "public" && !isAuthenticated) {
    return (
      <div className="space-y-6">
        <header className="space-y-1">
          <h1 className="title-page">{t("favorites.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("favorites.subtitle")}</p>
        </header>
        <EmptyState
          icon={<Heart className="h-7 w-7 text-heart" aria-hidden="true" />}
          title={t("favorites.signInTitle")}
          description={t("favorites.signInDescription")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <AppButton asChild size="default">
                <AppLink href={`${ROUTES.AUTH.LOGIN}?next=${encodeURIComponent(ROUTES.PUBLIC.FAVORITES)}`}>{t("nav.signIn")}</AppLink>
              </AppButton>
              <AppButton asChild variant="outline" size="default">
                <AppLink href={ROUTES.PUBLIC.TOOLS}>{t("favorites.browseTools")}</AppLink>
              </AppButton>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="title-page">{t("favorites.title")}</h1>
            {favoritesLoaded && (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium tabular-nums text-secondary-foreground">
                {favorites.length}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t("favorites.subtitle")}</p>
        </div>

        {mode === "public" && (
          <AppButton asChild variant="outline" size="sm">
            <AppLink href={ROUTES.ACCOUNT.FAVORITES}>{t("favorites.manageInProfile")}</AppLink>
          </AppButton>
        )}
      </div>

      {!favoritesLoaded ? (
        <AppGridSkeleton count={3} className="ui-card-grid" />
      ) : favorites.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-7 w-7 text-heart" aria-hidden="true" />}
          title={t("favorites.emptyTitle")}
          description={t("favorites.emptyDescription")}
          action={
            <AppButton asChild variant="outline" size="sm">
              <AppLink href={ROUTES.PUBLIC.TOOLS}>{t("favorites.browseTools")}</AppLink>
            </AppButton>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <AppInput
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("favorites.searchPlaceholder")}
                aria-label={t("favorites.searchPlaceholder")}
                className="pl-9"
              />
            </div>

            {categories.length > 1 && (
              <ChipScroller
                label={t("favorites.allCategories")}
                selectedKey={categoryFilter === "ALL" ? "all" : categoryFilter}
                className="sm:flex-1"
              >
                <AppButton
                  bare
                  className="ui-chip"
                  data-chip-key="all"
                  aria-pressed={categoryFilter === "ALL"}
                  onClick={() => setCategoryFilter("ALL")}
                >
                  {t("favorites.allCategories")}
                </AppButton>
                {categories.map((c) => (
                  <AppButton
                    bare
                    key={c.slug}
                    className="ui-chip"
                    data-chip-key={c.slug}
                    aria-pressed={categoryFilter === c.slug}
                    onClick={() => setCategoryFilter(c.slug)}
                  >
                    {c.name}
                  </AppButton>
                ))}
              </ChipScroller>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title={t("favorites.noMatchTitle")}
              description={t("favorites.noMatchDescription")}
              action={
                <AppButton
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setCategoryFilter("ALL");
                  }}
                >
                  {t("common.clearFilters")}
                </AppButton>
              }
            />
          ) : (
            <div ref={resultsRef} className="scroll-mt-24 space-y-4">
              {hasMore && <SkipToFooter />}
              <div className={`ui-card-grid ${LAZY_CARDS}`}>
                {shown.map((tool) => (
                  <ToolCard key={tool.id} tool={tool} />
                ))}
              </div>
              <InfiniteFooter pages={pages} hasMore={hasMore} onLoadMore={() => setVisible({ sig, pages: pages + 1 })} />
            </div>
          )}
        </>
      )}
      <BackToTop />
    </div>
  );
}
