/* ToolsExplorer: category combobox + search box + tool grid with pagination (15 per page).
 * Everything goes through the API: searching, picking a category and changing page each call it. */
"use client";

import { AppButton } from "@/components/custom/app-button";
import { AppInput } from "@/components/custom/app-input";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { AppCombobox } from "@/components/custom/app-combobox";
import { AppSkeleton, ToolGridSkeleton } from "@/components/custom/app-skeleton";
import { CategoryIcon } from "@/components/site/category-icon";
import { ToolGrid } from "@/components/site/tool-grid";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { useI18n } from "@/context/i18n-provider";
import { usePublicCategories } from "@/hooks/use-public-categories";
import { SEARCH_DEBOUNCE_MS, useDebounce } from "@/utils/debounce/debounce";
import { useEncryptedRouteState } from "@/hooks/use-encrypted-route-state";
import { categoryGradient } from "@/lib/category-tone";
import { searchPublicTools } from "@/features/categories/services/public-category.service";
import { useCategoryTree } from "@/features/categories/hooks/use-category-tree";
import type { Paged, ToolSummary } from "@/features/categories";

const PAGE_SIZE = 15;

/** Searchable tool list with category and group filters. */
export function ToolsExplorer({
  initialCategory = "",
  initialGroup = "",
  initialQuery = "",
}: {
  initialCategory?: string;
  initialGroup?: string;
  initialQuery?: string;
}) {
  const { t, locale } = useI18n();
  const searchParams = useSearchParams();
  const hasToken = Boolean(searchParams.get("q"));
  const legacyCategory = !hasToken ? (searchParams.get("category") ?? "").slice(0, 80) : "";
  const legacyGroup = !hasToken ? (searchParams.get("group") ?? "").slice(0, 80) : "";

  // category / group / search / page live in the encrypted ?q= token; the old plain ?category= ?group= ?q=word links still work once
  const defaults = useMemo(() => ({ search: "", category: "", group: "", pageNo: 1 }), []);
  const { initial, write } = useEncryptedRouteState(
    defaults,
    (st) => {
      const nextCategory = !hasToken && legacyCategory ? legacyCategory : st.category;
      const nextGroup = !hasToken && (legacyCategory || legacyGroup) ? legacyGroup : st.group;
      submitted.current = st.search;
      // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
      setQuery(st.search);
      // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
      setCategory(nextCategory);
      // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
      setGroup(nextGroup);
      // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
      setPageState({ page: st.pageNo, forSearch: st.search.trim() });
    },
    { legacyParams: ["category", "group"] },
  );
  const start = initial ?? {
    search: initialQuery,
    category: legacyCategory || initialCategory,
    group: legacyGroup || initialGroup,
    pageNo: 1,
  };
  const submitted = useRef<string>(start.search);
  const [category, setCategory] = useState(start.category);
  const [group, setGroup] = useState(start.group);
  const [query, setQuery] = useState(start.search);
  const [pageState, setPageState] = useState({ page: start.pageNo, forSearch: start.search.trim() });
  const [data, setData] = useState<Paged<ToolSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const typed = useDebounce(query, SEARCH_DEBOUNCE_MS);
  // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
  const debounced = query === submitted.current ? query : typed;
  const trimmed = debounced.trim();
  // page returns to 1 only when the applied (debounced, trimmed) search changed
  const page = pageState.forSearch === trimmed ? pageState.page : 1;
  const setPage = (n: number) => setPageState({ page: n, forSearch: trimmed });

  const mountedLegacyRef = useRef(false);
  const prevLegacyRef = useRef(`${hasToken ? "1" : "0"}|${legacyCategory}|${legacyGroup}`);
  useEffect(() => {
    const sig = `${hasToken ? "1" : "0"}|${legacyCategory}|${legacyGroup}`;
    if (!mountedLegacyRef.current) {
      mountedLegacyRef.current = true;
      prevLegacyRef.current = sig;
      return;
    }
    if (sig === prevLegacyRef.current) return;
    prevLegacyRef.current = sig;
    if (!hasToken && (legacyCategory || legacyGroup)) {
      setCategory(legacyCategory);
      setGroup(legacyGroup);
      setPageState((prev) => ({ page: 1, forSearch: prev.forSearch }));
    }
  }, [hasToken, legacyCategory, legacyGroup]);

  useEffect(() => {
    write({ search: trimmed, category, group, pageNo: page });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, category, group, page]);

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
    submitted.current = query; // Enter with an unchanged trimmed search is a no-op (dedupe key)
  };
  const request = useRef(0);
  const { categories, loading: loadingCategories, search: searchCategories } = usePublicCategories();
  const activeCategory = useMemo(() => categories.find((c) => c.slug === category), [categories, category]);

  const { tree, loading: loadingGroups } = useCategoryTree(true);
  // subcategories of the picked category are the filter chips
  const groups = useMemo(() => tree.find((c) => c.slug === category)?.children ?? [], [tree, category]);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    try {
      const result = await searchPublicTools(
        { search: trimmed, categorySlug: category || undefined, subcategorySlug: group || undefined, pageNo: page, pageSize: PAGE_SIZE },
        locale,
      );
      if (id === request.current) setData(result);
    } catch {
      if (id === request.current) setData(null);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [trimmed, category, group, page, locale]);

  const lastFetchedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = JSON.stringify([trimmed, category, group, page, locale]);
    if (lastFetchedKeyRef.current === key) return;
    lastFetchedKeyRef.current = key;
    load();
  }, [load, trimmed, category, group, page, locale]);

  const total = data?.totalElements ?? 0;

  return (
    <div className="space-y-6">
      {/* header: title on the left, category combobox + search on the right */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{activeCategory ? activeCategory.name : t("nav.tools")}</h1>
          <p className="mt-1 text-muted-foreground" aria-live="polite">
            {loading && !data
              ? t("category.loading")
              : total === 1
                ? t("category.readyCountOne")
                : t("category.readyCount", { count: total })}
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
          {categories.length > 1 && (
            <div className="sm:w-64">
              <AppCombobox
                value={category}
                onValueChange={(v) => {
                  setCategory(v);
                  setGroup("");
                  setPage(1);
                }}
                options={categories.map((c) => ({
                  value: c.slug,
                  label: c.name,
                  hint: String(c.implementedTools),
                  icon: (
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
                      style={{ background: categoryGradient(c.slug) }}
                    >
                      <CategoryIcon name={c.icon} className="h-3.5 w-3.5" />
                    </span>
                  ),
                }))}
                onSearchChange={searchCategories}
                loading={loadingCategories}
                placeholder={t("category.allCategories")}
                searchPlaceholder={t("category.searchCategories")}
                clearLabel={t("category.allCategories")}
                emptyText={t("category.noCategoryFound")}
              />
            </div>
          )}

          <form role="search" onSubmit={submitSearch} className="flex items-center gap-2 sm:w-96">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <AppInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("category.searchTools")}
                aria-label={t("category.searchTools")}
                maxLength={100}
                className="h-11 w-full rounded-full border-0 bg-card pl-11 pr-10 text-sm shadow-none outline-none ring-1 ring-border/70 transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary"
              />
              {loading ? (
                <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
              ) : query ? (
                <AppButton
                  bare
                  type="button"
                  aria-label={t("category.clearSearch")}
                  onClick={() => {
                    setQuery("");
                    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
                    submitted.current = "";
                  }}
                  className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent"
                >
                  <X className="h-3 w-3" />
                </AppButton>
              ) : null}
            </div>
            <AppButton
              bare
              type="submit"
              data-testid="category-search-submit"
              className="h-11 shrink-0 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              {t("common.search")}
            </AppButton>
          </form>
        </div>
      </div>

      {loadingGroups && groups.length === 0 ? (
        <div className="flex items-center gap-2 overflow-hidden pb-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <AppSkeleton key={i} className="h-7 w-24 shrink-0 rounded-full" />
          ))}
        </div>
      ) : (
        groups.length > 0 && (
          <div
            className="scrollbar-hide flex items-center gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label={t("category.allSubcategories")}
          >
            <AppButton
              bare
              type="button"
              onClick={() => {
                setGroup("");
                setPage(1);
              }}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                !group
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {t("category.allSubcategories")}
            </AppButton>
            {groups.map((g) => (
              <AppButton
                bare
                key={g.id}
                type="button"
                onClick={() => {
                  setGroup(g.slug);
                  setPage(1);
                }}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  group === g.slug
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                {g.name}
              </AppButton>
            ))}
          </div>
        )
      )}

      {loading ? (
        <ToolGridSkeleton count={PAGE_SIZE} />
      ) : (
        <ToolGrid tools={data?.content ?? []} showCategory emptyTitle={t("site.noToolsTitle")} emptyDescription={t("site.noToolsHint")} />
      )}

      {data && data.totalPages > 1 && (
        <div className="flex justify-center pt-2">
          <CustomPagination currentPage={page} totalPages={data.totalPages} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
