"use client";

/** Favorites view component (site area). */
import { useMemo, useState } from "react";
import { Heart, Search } from "lucide-react";
import { AppButton, AppGridSkeleton, AppInput, AppLink, AppToggleButton, EmptyState } from "@/components/custom";
import { ToolCard } from "@/components/site/tool-card";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useAppSelector } from "@/redux/store";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { selectAccount } from "@/features/auth/account/store/selectors/account-selectors";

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

  if (mode === "public" && !isAuthenticated) {
    return (
      <div className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{t("favorites.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("favorites.subtitle")}</p>
        </header>
        <EmptyState
          icon={<Heart className="h-7 w-7 text-rose-500" aria-hidden="true" />}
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
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("favorites.title")}</h1>
            {favoritesLoaded && (
              <span className="bg-primary/12 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums text-primary">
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
        <AppGridSkeleton count={3} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" />
      ) : favorites.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-7 w-7 text-rose-500" aria-hidden="true" />}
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
              <div className="flex flex-wrap items-center gap-1.5">
                <AppToggleButton
                  active={categoryFilter === "ALL"}
                  onClick={() => setCategoryFilter("ALL")}
                  className="rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                  activeClassName="bg-primary text-primary-foreground"
                  inactiveClassName="bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {t("favorites.allCategories")}
                </AppToggleButton>
                {categories.map((c) => (
                  <AppToggleButton
                    key={c.slug}
                    active={categoryFilter === c.slug}
                    onClick={() => setCategoryFilter(c.slug)}
                    className="rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                    activeClassName="bg-primary text-primary-foreground"
                    inactiveClassName="bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {c.name}
                  </AppToggleButton>
                ))}
              </div>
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((tool) => (
                <ToolCard key={tool.id} tool={tool} showCategory />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
