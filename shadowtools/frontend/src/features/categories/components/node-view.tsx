/* Category / subcategory / group page: tree navigation, search and filters, child cards, popular rows and tool sections. */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PanelLeft } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { AppSheet, AppSheetContent, AppSheetTitle, AppSheetTrigger } from "@/components/custom/app-sheet";
import { AppTabs } from "@/components/custom/app-tabs";
import { AppToggleButton } from "@/components/custom/app-toggle-button";
import { ToolGridSkeleton } from "@/components/custom/app-skeleton";
import { BackToTop } from "@/components/site/back-to-top";
import { EmptyState } from "@/components/site/empty-state";
import { InfiniteFooter, LAZY_CARDS, SkipToFooter } from "@/components/site/infinite-list";
import { ToolGrid } from "@/components/site/tool-grid";
import { useI18n } from "@/context/i18n-provider";
import { toBatch, useInfiniteList, useListMemory, useScrollToResults } from "@/hooks/use-infinite-list";
import { toolKind, type ToolKind } from "@/lib/category-path";
import { BATCH_SIZE } from "@/lib/list-batch";
import { SEARCH_DEBOUNCE_MS, useDebounce } from "@/utils/debounce/debounce";
import { fetchAllNodeTools, fetchCategoryNode } from "../services/public-category.service";
import { CategoryTreeNav } from "./category-tree-nav";
import { NodeHeader } from "./node-header";
import { ChildGrid, ToolRow } from "./node-overview";
import { GroupIndex, ToolSections, type ToolSection } from "./tool-sections";
import type { CategoryNode, CategoryNodeData, ToolSummary } from "@/features/categories";

type KindFilter = "all" | ToolKind;

export interface NodeViewProps {
  initial: CategoryNodeData;
  tree: readonly CategoryNode[];
  /** Slug of the top-level category (colour seed). */
  tone: string;
}

/** Interactive body of every category page. */
export function NodeView({ initial, tree, tone }: NodeViewProps) {
  const { t, locale } = useI18n();
  const node = initial.node;
  const flat = node.level === 0; // categories load server batches on scroll; deeper nodes load everything and group it locally
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [onlyFeatured, setOnlyFeatured] = useState(false);
  const [onlyPopular, setOnlyPopular] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [retry, setRetry] = useState(0);
  const typed = useDebounce(query, SEARCH_DEBOUNCE_MS);
  // a restored search applies at once, without waiting for the debounce
  const restored = useRef<string | null>(null);
  const search = (query === restored.current ? query : typed).trim();
  const overview = !search && !onlyFeatured && !onlyPopular;
  const sig = JSON.stringify([node.path, search, onlyFeatured, onlyPopular]);
  const key = JSON.stringify([sig, locale]);
  const initialSig = JSON.stringify([node.path, "", false, false]);
  const initialKey = JSON.stringify([initialSig, locale]);
  const [state, setState] = useState<{ key: string; data: CategoryNodeData; failed: boolean }>({
    key: initialKey,
    data: initial,
    failed: false,
  });
  const data = state.data;
  const incomplete = !flat && data.tools.content.length < data.tools.totalElements;
  const path = node.path.split("/");
  const base = { path, search: search || undefined, featured: onlyFeatured || undefined, popular: onlyPopular || undefined };
  const list = useInfiniteList<ToolSummary>({
    queryKey: key,
    fetchPage: async (pageNo, signal) => {
      // deeper nodes use the effect below
      if (!flat) return { items: [], total: 0, hasMore: false };
      const next = await fetchCategoryNode({ ...base, pageNo, pageSize: BATCH_SIZE }, locale, signal);
      if (pageNo === 1 && !signal.aborted) setState({ key, data: next, failed: false });
      return toBatch(next.tools, pageNo);
    },
    initial: flat ? { key: initialKey, ...toBatch(initial.tools, 1) } : undefined,
  });
  const loading = flat ? !list.failed && list.pages === 0 : state.key !== key || (incomplete && !state.failed);
  const failed = flat ? list.failed : state.failed && state.key === key;

  useEffect(() => {
    if (flat || (state.key === key && !incomplete)) return;
    let live = true;
    fetchAllNodeTools(base, locale)
      .then((next) => live && setState({ key, data: next, failed: false }))
      .catch(() => live && setState((prev) => ({ ...prev, key, failed: true })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` already encodes every input of the request
  }, [key, retry]);

  const resultsRef = useRef<HTMLDivElement>(null);
  useScrollToResults(resultsRef, JSON.stringify([sig, kind]));
  useListMemory({
    sig,
    filters: { query: search, kind, onlyFeatured, onlyPopular },
    pages: flat ? list.pages : 1,
    ended: flat ? !list.loading && (!list.hasMore || list.moreFailed) : true,
    ready: !loading,
    onRestore: (saved) => {
      restored.current = saved.filters.query;
      setQuery(saved.filters.query);
      setKind(saved.filters.kind);
      setOnlyFeatured(saved.filters.onlyFeatured);
      setOnlyPopular(saved.filters.onlyPopular);
      if (flat) list.restore(JSON.stringify([saved.sig, locale]), saved.pages);
    },
  });

  const tools = useMemo(() => data.tools.content.filter((x) => kind === "all" || toolKind(x) === kind), [data, kind]);
  const flatTools = list.items;
  const sections = useMemo<ToolSection[]>(() => {
    if (flat || data.children.length === 0 || data.children[0].level !== 2) return [];
    const known = new Set(data.children.map((g) => g.slug));
    const list = data.children.map((g) => ({
      key: g.slug,
      name: g.name,
      total: g.implementedTools,
      tools: tools.filter((x) => x.groupSlug === g.slug),
    }));
    const rest = tools.filter((x) => !x.groupSlug || !known.has(x.groupSlug));
    return rest.length ? [...list, { key: "other", name: t("category.otherTools"), total: rest.length, tools: rest }] : list;
  }, [flat, data, tools, t]);

  const toolsLabel = t("category.tools");
  const kinds: { value: KindFilter; label: string }[] = [
    { value: "all", label: t("category.kind.all") },
    { value: "generator", label: t("category.kind.generator") },
    { value: "analyzer", label: t("category.kind.analyzer") },
    { value: "checker", label: t("category.kind.checker") },
  ];
  const filtered = !overview || kind !== "all";
  const showKinds = !flat && data.tools.totalElements > 12;

  const treeNav = (onNavigate?: () => void) => <CategoryTreeNav tree={tree} activePath={node.path} onNavigate={onNavigate} />;
  const reset = () => {
    setQuery("");
    setKind("all");
    setOnlyFeatured(false);
    setOnlyPopular(false);
  };

  let body;
  if (failed) {
    body = (
      <EmptyState
        variant="error"
        title={t("category.loadFailed")}
        onRetry={() => {
          if (flat) return list.retry();
          setState((prev) => ({ ...prev, key: "", failed: false }));
          setRetry((n) => n + 1);
        }}
      />
    );
  } else if (loading) {
    body = <ToolGridSkeleton count={flat ? 6 : 9} />;
  } else if (flat && overview) {
    body = (
      <div className="space-y-12 lg:space-y-16">
        {data.children.length > 0 ? (
          <section aria-label={t("category.subcategories")} className="space-y-5">
            <h2 className="title-section">{t("category.subcategories")}</h2>
            <ChildGrid nodes={data.children} />
          </section>
        ) : (
          <EmptyState title={t("category.noSubcategories")} />
        )}
        <ToolRow title={t("category.popular")} tools={data.popularTools} testId="popular-row" />
        <ToolRow title={t("category.featured")} tools={data.featuredTools} testId="featured-row" />
      </div>
    );
  } else if (flat) {
    body = (
      <div className="space-y-4">
        {list.hasMore && <SkipToFooter />}
        <ToolGrid tools={flatTools} className={LAZY_CARDS} emptyTitle={t("category.noMatch")} emptyDescription={t("category.noMatchHint")} />
        <InfiniteFooter
          pages={list.pages}
          hasMore={list.hasMore}
          loadingMore={list.loadingMore}
          failed={list.moreFailed}
          onLoadMore={list.loadMore}
          onRetry={list.retry}
        />
      </div>
    );
  } else {
    body = (
      <div className="space-y-12 lg:space-y-16">
        {overview && kind === "all" && (
          <>
            <ToolRow title={t("category.popular")} tools={data.popularTools} testId="popular-row" />
            <ToolRow title={t("category.featured")} tools={data.featuredTools} testId="featured-row" />
          </>
        )}
        {sections.length > 0 ? (
          <>
            <GroupIndex sections={sections.filter((s) => !filtered || s.tools.length > 0)} />
            {tools.length === 0 ? (
              <EmptyState
                variant="search"
                title={t("category.noMatch")}
                description={t("category.noMatchHint")}
                onRetry={reset}
                retryLabel={t("category.clearFilters")}
              />
            ) : (
              <ToolSections sections={sections} hideEmpty={filtered} />
            )}
          </>
        ) : (
          <ToolGrid tools={tools} className={LAZY_CARDS} emptyTitle={t("category.noMatch")} emptyDescription={t("category.noMatchHint")} />
        )}
      </div>
    );
  }

  return (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
      <aside className="hidden lg:block">
        <div className="sticky top-[calc(var(--header-height)+1rem)] max-h-[calc(100vh-var(--header-height)-2rem)] overflow-y-auto pr-1">{treeNav()}</div>
      </aside>

      <div className="min-w-0 space-y-6">
        <NodeHeader
          node={node}
          crumbs={initial.breadcrumbs}
          homeLabel={t("nav.home")}
          categoriesLabel={t("nav.categories")}
          toolsLabel={toolsLabel}
          breadcrumbLabel={t("category.breadcrumb")}
          tone={tone}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <AppSheet open={drawer} onOpenChange={setDrawer}>
            <AppSheetTrigger asChild>
              <AppButton variant="outline" className="lg:hidden" leftIcon={<PanelLeft />} data-testid="open-tree">
                {t("category.browse")}
              </AppButton>
            </AppSheetTrigger>
            <AppSheetContent side="left" className="w-80 max-w-[85vw] overflow-y-auto">
              <AppSheetTitle className="mb-4">{t("category.browse")}</AppSheetTitle>
              {treeNav(() => setDrawer(false))}
            </AppSheetContent>
          </AppSheet>
          <div className="min-w-0 flex-1">
            <AppSearchInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery("")}
              clearLabel={t("category.clearSearch")}
              placeholder={t("category.searchIn", { name: node.name })}
              aria-label={t("category.searchIn", { name: node.name })}
              maxLength={100}
              className="h-11"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AppToggleButton
              look="pill"
              className="min-h-11 px-4 text-sm"
              active={onlyFeatured}
              onClick={() => setOnlyFeatured((v) => !v)}
            >
              {t("category.onlyFeatured")}
            </AppToggleButton>
            <AppToggleButton
              look="pill"
              className="min-h-11 px-4 text-sm"
              active={onlyPopular}
              onClick={() => setOnlyPopular((v) => !v)}
            >
              {t("category.onlyPopular")}
            </AppToggleButton>
          </div>
        </div>

        {showKinds && <AppTabs look="pill" aria-label={t("category.kind.label")} items={kinds} value={kind} onValueChange={setKind} />}

        <div ref={resultsRef} className="scroll-mt-24">
          {body}
        </div>

        {initial.relatedNodes.length > 0 && overview && (
          <section aria-label={t("category.related")} className="space-y-5 border-t border-border/60 pt-6 lg:pt-10" data-testid="related-nodes">
            <h2 className="title-section">{t("category.related")}</h2>
            <ChildGrid nodes={initial.relatedNodes} />
          </section>
        )}
      </div>
      <BackToTop />
    </div>
  );
}
