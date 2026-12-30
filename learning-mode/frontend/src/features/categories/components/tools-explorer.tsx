/* ToolsExplorer: category combobox + search box + tool grid that loads more as the visitor scrolls.
 * Everything goes through the API: searching, picking a category and each further batch call it. */
"use client";

import { AppButton } from "@/components/custom/app-button";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { AppLink } from "@/components/custom/app-link";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ROUTES } from "@/constants/app-routes/routes";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppCombobox } from "@/components/custom/app-combobox";
import { AppSkeleton, ToolGridSkeleton } from "@/components/custom/app-skeleton";
import { BackToTop } from "@/components/site/back-to-top";
import { ChipScroller } from "@/components/site/chip-scroller";
import { EmptyState } from "@/components/site/empty-state";
import { InfiniteFooter, LAZY_CARDS, SkipToFooter } from "@/components/site/infinite-list";
import { ToolGrid } from "@/components/site/tool-grid";
import { useI18n } from "@/context/i18n-provider";
import { usePublicCategories } from "@/hooks/use-public-categories";
import { SEARCH_DEBOUNCE_MS, useDebounce } from "@/utils/debounce/debounce";
import { useEncryptedRouteState } from "@/hooks/use-encrypted-route-state";
import { toBatch, useInfiniteList, useListMemory, useScrollToResults } from "@/hooks/use-infinite-list";
import { BATCH_SIZE } from "@/lib/list-batch";
import { decodeRouteState } from "@/lib/route-state";
import { searchPublicTools } from "@/features/categories/services/public-category.service";
import { useCategoryTree } from "@/features/categories/hooks/use-category-tree";
import type { Paged, ToolSummary } from "@/features/categories";

/** Searchable tool list with category and group filters. */
export function ToolsExplorer({
  initialCategory = "",
  initialGroup = "",
  initialQuery = "",
  embedded = false,
  initialData,
}: {
  initialCategory?: string;
  initialGroup?: string;
  initialQuery?: string;
  /** A section of another page: h2 heading, no breadcrumbs, a link to /tools, and the page URL is left alone. */
  embedded?: boolean;
  /** First unfiltered page already loaded by the server. */
  initialData?: Paged<ToolSummary>;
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
    },
    { legacyParams: ["category", "group"] },
  );
  const start = initial ?? {
    search: initialQuery,
    category: legacyCategory || initialCategory,
    group: legacyGroup || initialGroup,
  };
  const submitted = useRef<string>(start.search);
  const [category, setCategory] = useState(start.category);
  const [group, setGroup] = useState(start.group);
  const [query, setQuery] = useState(start.search);
  const typed = useDebounce(query, SEARCH_DEBOUNCE_MS);
  // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
  const debounced = query === submitted.current ? query : typed;
  const trimmed = debounced.trim();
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
    }
  }, [hasToken, legacyCategory, legacyGroup]);

  useEffect(() => {
    // pageNo stays in the URL state only so that older shared links still decode
    if (!embedded) write({ search: trimmed, category, group, pageNo: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, category, group]);

  // the header search while already on /tools puts a plain ?q=word in the URL: take it as a new search
  const urlQuery = searchParams.get("q");
  const seenUrlQuery = useRef(urlQuery);
  useEffect(() => {
    if (urlQuery === seenUrlQuery.current) return;
    seenUrlQuery.current = urlQuery;
    if (embedded || !urlQuery || decodeRouteState(urlQuery)) return;
    const word = urlQuery.slice(0, 100);
    submitted.current = word;
    setQuery(word);
    setCategory("");
    setGroup("");
  }, [urlQuery, embedded]);

  const { categories, loading: loadingCategories, search: searchCategories } = usePublicCategories();
  const activeCategory = useMemo(() => categories.find((c) => c.slug === category), [categories, category]);

  const { tree, loading: loadingGroups } = useCategoryTree(!embedded || Boolean(category));
  // subcategories of the picked category are the filter chips
  const groups = useMemo(() => tree.find((c) => c.slug === category)?.children ?? [], [tree, category]);

  const sig = JSON.stringify([trimmed, category, group]);
  const keyFor = (filters: string) => `tools|${embedded}|${locale}|${filters}`;
  const list = useInfiniteList<ToolSummary>({
    queryKey: keyFor(sig),
    fetchPage: (pageNo, signal) =>
      searchPublicTools(
        { search: trimmed, categorySlug: category || undefined, subcategorySlug: group || undefined, pageNo, pageSize: BATCH_SIZE },
        locale,
        signal,
      ).then((result) => toBatch(result, pageNo)),
    initial: initialData ? { key: keyFor(JSON.stringify(["", "", ""])), ...toBatch(initialData, 1) } : undefined,
  });

  const resultsRef = useRef<HTMLDivElement>(null);
  useScrollToResults(resultsRef, sig);
  useListMemory({
    sig,
    filters: { search: trimmed, category, group },
    pages: list.pages,
    ended: !list.loading && (!list.hasMore || list.moreFailed),
    ready: !list.loading,
    onRestore: (saved) => {
      // on /tools the URL already carries the filters; the home page section has to put them back itself
      if (embedded) {
        submitted.current = saved.filters.search;
        setQuery(saved.filters.search);
        setCategory(saved.filters.category);
        setGroup(saved.filters.group);
      } else if (saved.sig !== sig) return;
      list.restore(keyFor(saved.sig), saved.pages);
    },
  });

  // the combobox search narrows `categories`; the largest sum seen is the unfiltered one
  const [allTotal, setAllTotal] = useState(0);
  const shownTotal = categories.reduce((n, c) => n + c.implementedTools, 0);
  if (shownTotal > allTotal) setAllTotal(shownTotal);

  const total = list.total;
  const numbers = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US");

  return (
    <div className="space-y-6">
      {!embedded && (
        <Breadcrumbs
          label={t("category.breadcrumb")}
          items={[
            { name: t("nav.home"), href: "/" },
            { name: t("nav.tools"), href: ROUTES.PUBLIC.TOOLS },
          ]}
        />
      )}
      {/* header: title on the left, category combobox + search on the right */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          {embedded ? (
            <h2 className="title-feature">{t("home.allTools")}</h2>
          ) : (
            <h1 className="title-page">{activeCategory ? activeCategory.name : t("nav.tools")}</h1>
          )}
          <p className="mt-1.5 text-sm text-muted-foreground" aria-live="polite">
            {list.loading && total === 0
              ? t("category.loading")
              : total === 1
                ? t("category.readyCountOne")
                : t("category.readyCount", { count: numbers.format(total) })}
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
          {categories.length > 1 && (
            <div className="sm:w-64">
              <AppCombobox
                value={category}
                variant="field"
                className="border-input"
                onValueChange={(v) => {
                  setCategory(v);
                  setGroup("");
                }}
                options={categories.map((c) => ({
                  value: c.slug,
                  label: c.name,
                  hint: numbers.format(c.implementedTools),
                }))}
                onSearchChange={searchCategories}
                loading={loadingCategories}
                placeholder={t("category.allCategories")}
                searchPlaceholder={t("category.searchCategories")}
                clearLabel={t("category.allCategories")}
                clearHint={allTotal ? numbers.format(allTotal) : undefined}
                emptyText={t("category.noCategoryFound")}
              />
            </div>
          )}

          <div role="search" className="min-w-0 sm:flex-1 lg:w-80">
            <AppSearchInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery("")}
              clearLabel={t("category.clearSearch")}
              placeholder={t("category.searchTools")}
              aria-label={t("category.searchTools")}
              maxLength={100}
            />
          </div>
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
          <ChipScroller label={t("category.allSubcategories")} selectedKey={group || "all"}>
            <AppButton bare className="ui-chip" data-chip-key="all" aria-pressed={!group} onClick={() => setGroup("")}>
              {t("category.allSubcategories")}
            </AppButton>
            {groups.map((g) => (
              <AppButton
                bare
                key={g.id}
                className="ui-chip"
                data-chip-key={g.slug}
                aria-pressed={group === g.slug}
                onClick={() => setGroup(g.slug)}
              >
                {g.name}
              </AppButton>
            ))}
          </ChipScroller>
        )
      )}

      <div ref={resultsRef} className="scroll-mt-24 space-y-4">
        {list.hasMore && <SkipToFooter />}
        {list.failed ? (
          <EmptyState variant="error" title={t("category.loadFailed")} onRetry={list.retry} />
        ) : list.pages === 0 ? (
          <ToolGridSkeleton count={12} />
        ) : (
          <>
            <ToolGrid
              tools={list.items}
              className={LAZY_CARDS}
              emptyTitle={t("site.noToolsTitle")}
              emptyDescription={t("site.noToolsHint")}
            />
            <InfiniteFooter
              pages={list.pages}
              hasMore={list.hasMore}
              loadingMore={list.loadingMore}
              failed={list.moreFailed}
              onLoadMore={list.loadMore}
              onRetry={list.retry}
            />
          </>
        )}
      </div>

      {embedded && (
        <div className="flex justify-center">
          <AppButton asChild variant="secondary">
            <AppLink href={ROUTES.PUBLIC.TOOLS}>{t("hero.browse")}</AppLink>
          </AppButton>
        </div>
      )}
      <BackToTop />
    </div>
  );
}
