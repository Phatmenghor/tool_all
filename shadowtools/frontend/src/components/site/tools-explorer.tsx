/* ToolsExplorer: category combobox + search box + tool grid with pagination (15 per page).
 * Everything goes through the API: searching, picking a category and changing page each call it. */
"use client";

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
import { axiosClient } from "@/utils/axios";
import type { Paged, ToolSummary } from "@/types/catalog";

const PAGE_SIZE = 15;

interface GroupChip {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export function ToolsExplorer({ initialCategory = "", initialGroup = "", initialQuery = "" }: { initialCategory?: string; initialGroup?: string; initialQuery?: string }) {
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
      setQuery(st.search);
      setCategory(nextCategory);
      setGroup(nextGroup);
      setPageState({ page: st.pageNo, forSearch: st.search.trim() });
    },
    { legacyParams: ["category", "group"] }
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
  const [groups, setGroups] = useState<GroupChip[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [query, setQuery] = useState(start.search);
  const [pageState, setPageState] = useState({ page: start.pageNo, forSearch: start.search.trim() });
  const [data, setData] = useState<Paged<ToolSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const typed = useDebounce(query, SEARCH_DEBOUNCE_MS);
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
    submitted.current = query; // Enter with an unchanged trimmed search is a no-op (dedupe key)
  };
  const request = useRef(0);
  const { categories, loading: loadingCategories, search: searchCategories } = usePublicCategories();
  const activeCategory = useMemo(() => categories.find((c) => c.slug === category), [categories, category]);

  useEffect(() => {
    const targetCat = category || "pdf-tools";
    let active = true;
    setGroups([]);
    setLoadingGroups(true);
    axiosClient
      .get<{ data: GroupChip[] }>(`/api/v1/public/categories/${targetCat}/groups`, { params: { lang: locale } })
      .then((res) => {
        if (active) setGroups((res.data.data ?? []).filter((g) => g.status === "ACTIVE"));
      })
      .catch(() => {
        if (active) setGroups([]);
      })
      .finally(() => {
        if (active) setLoadingGroups(false);
      });
    return () => { active = false; };
  }, [category, locale]);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    try {
      const res = await axiosClient.post<{ data: Paged<ToolSummary> }>("/api/v1/public/tools/all", {
        search: trimmed,
        categorySlug: category || undefined,
        groupSlug: group || undefined,
        pageNo: page,
        pageSize: PAGE_SIZE,
      }, { params: { lang: locale } });
      if (id === request.current) setData(res.data.data);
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
            {loading && !data ? t("catalog.loading") : total === 1 ? t("catalog.readyCountOne") : t("catalog.readyCount", { count: total })}
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
          {categories.length > 1 && (
            <div className="sm:w-64">
              <AppCombobox
                value={category}
                onValueChange={(v) => { setCategory(v); setGroup(""); setPage(1); }}
                options={categories.map((c) => ({
                  value: c.slug,
                  label: c.name,
                  hint: String(c.implementedTools),
                  icon: (
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg text-white" style={{ background: categoryGradient(c.slug) }}>
                      <CategoryIcon name={c.icon} className="h-3.5 w-3.5" />
                    </span>
                  ),
                }))}
                onSearchChange={searchCategories}
                loading={loadingCategories}
                placeholder={t("catalog.allCategories")}
                searchPlaceholder={t("catalog.searchCategories")}
                clearLabel={t("catalog.allCategories")}
                emptyText={t("catalog.noCategoryFound")}
              />
            </div>
          )}

          <form role="search" onSubmit={submitSearch} className="flex items-center gap-2 sm:w-96">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("catalog.searchTools")}
                aria-label={t("catalog.searchTools")}
                maxLength={100}
                className="h-11 w-full rounded-full bg-card pl-11 pr-10 text-sm ring-1 ring-border/70 outline-none transition placeholder:text-muted-foreground focus:ring-2 focus:ring-primary"
              />
              {loading ? (
                <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
              ) : query ? (
                <button type="button" aria-label={t("catalog.clearSearch")} onClick={() => { setQuery(""); submitted.current = ""; }} className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent">
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </div>
            <button type="submit" data-testid="catalog-search-submit" className="h-11 shrink-0 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:opacity-90">
              {t("common.search")}
            </button>
          </form>
        </div>
      </div>

      {loadingGroups && groups.length === 0 ? (
        <div className="flex items-center gap-2 overflow-hidden pb-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <AppSkeleton key={i} className="h-7 w-24 shrink-0 rounded-full" />
          ))}
        </div>
      ) : groups.length > 0 && (
        <div className="scrollbar-hide flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label={t("catalog.allGroups")}>
          <button
            type="button"
            onClick={() => { setGroup(""); setPage(1); }}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              !group ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
            }`}
          >
            {t("catalog.allGroups")}
          </button>
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => { setGroup(g.slug); setPage(1); }}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                group === g.slug ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <ToolGridSkeleton count={PAGE_SIZE} />
      ) : (
        <ToolGrid
          tools={data?.content ?? []}
          showCategory
          emptyTitle="No tools found"
          emptyDescription="Try a different word or pick another category."
        />
      )}

      {data && data.totalPages > 1 && (
        <div className="flex justify-center pt-2">
          <CustomPagination currentPage={page} totalPages={data.totalPages} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
