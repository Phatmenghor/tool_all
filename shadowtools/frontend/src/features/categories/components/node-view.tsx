/* Category / subcategory / group page: tree navigation, search and filters, child cards, popular rows and tool sections. */
"use client";

import { useEffect, useMemo, useState } from "react";
import { PanelLeft } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { AppSheet, AppSheetContent, AppSheetTitle, AppSheetTrigger } from "@/components/custom/app-sheet";
import { AppTabs } from "@/components/custom/app-tabs";
import { AppToggleButton } from "@/components/custom/app-toggle-button";
import { ToolGridSkeleton } from "@/components/custom/app-skeleton";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { EmptyState } from "@/components/site/empty-state";
import { ToolGrid } from "@/components/site/tool-grid";
import { useI18n } from "@/context/i18n-provider";
import { toolKind, type ToolKind } from "@/lib/category-path";
import { SEARCH_DEBOUNCE_MS, useDebounce } from "@/utils/debounce/debounce";
import { fetchAllNodeTools, fetchCategoryNode } from "../services/public-category.service";
import { CategoryTreeNav } from "./category-tree-nav";
import { NodeHeader } from "./node-header";
import { ChildGrid, ToolRow } from "./node-overview";
import { GroupIndex, ToolSections, type ToolSection } from "./tool-sections";
import type { CategoryNode, CategoryNodeData } from "@/features/categories";

const PAGE_SIZE = 24;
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
  const flat = node.level === 0; // categories page through server results; deeper nodes load everything and group it locally
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [onlyFeatured, setOnlyFeatured] = useState(false);
  const [onlyPopular, setOnlyPopular] = useState(false);
  const [page, setPage] = useState(1);
  const [drawer, setDrawer] = useState(false);
  const [retry, setRetry] = useState(0);
  const typed = useDebounce(query, SEARCH_DEBOUNCE_MS);
  const search = typed.trim();
  const overview = !search && !onlyFeatured && !onlyPopular;
  const key = JSON.stringify([node.path, search, onlyFeatured, onlyPopular, flat ? page : 0, locale]);
  const initialKey = JSON.stringify([node.path, "", false, false, flat ? 1 : 0, locale]);
  const [state, setState] = useState<{ key: string; data: CategoryNodeData; failed: boolean }>({
    key: initialKey,
    data: initial,
    failed: false,
  });
  const data = state.data;
  const incomplete = !flat && data.tools.content.length < data.tools.totalElements;
  const loading = state.key !== key || (incomplete && !state.failed);

  useEffect(() => {
    if (state.key === key && !incomplete) return;
    let live = true;
    const path = node.path.split("/");
    const base = { path, search: search || undefined, featured: onlyFeatured || undefined, popular: onlyPopular || undefined };
    const run = flat ? fetchCategoryNode({ ...base, pageNo: page, pageSize: PAGE_SIZE }, locale) : fetchAllNodeTools(base, locale);
    run
      .then((next) => live && setState({ key, data: next, failed: false }))
      .catch(() => live && setState((prev) => ({ ...prev, key, failed: true })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` already encodes every input of the request
  }, [key, retry]);

  const tools = useMemo(() => data.tools.content.filter((x) => kind === "all" || toolKind(x) === kind), [data, kind]);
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
    setPage(1);
  };

  let body;
  if (state.failed && state.key === key) {
    body = (
      <EmptyState
        variant="error"
        title={t("category.loadFailed")}
        onRetry={() => {
          setState((prev) => ({ ...prev, key: "", failed: false }));
          setRetry((n) => n + 1);
        }}
      />
    );
  } else if (loading) {
    body = <ToolGridSkeleton count={flat ? 6 : 9} />;
  } else if (flat && overview) {
    body = (
      <div className="space-y-8">
        {data.children.length > 0 ? (
          <section aria-label={t("category.subcategories")} className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight">{t("category.subcategories")}</h2>
            <ChildGrid nodes={data.children} tone={tone} toolsLabel={toolsLabel} />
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
        <ToolGrid tools={tools} showCategory emptyTitle={t("category.noMatch")} emptyDescription={t("category.noMatchHint")} />
        {data.tools.totalPages > 1 && (
          <div className="flex justify-center pt-2">
            <CustomPagination currentPage={page} totalPages={data.tools.totalPages} onPageChange={setPage} />
          </div>
        )}
      </div>
    );
  } else {
    body = (
      <div className="space-y-8">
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
          <ToolGrid tools={tools} emptyTitle={t("category.noMatch")} emptyDescription={t("category.noMatchHint")} />
        )}
      </div>
    );
  }

  return (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
      <aside className="hidden lg:block">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-1">{treeNav()}</div>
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
            <AppSheetContent side="left" className="w-80 overflow-y-auto">
              <AppSheetTitle className="mb-4">{t("category.browse")}</AppSheetTitle>
              {treeNav(() => setDrawer(false))}
            </AppSheetContent>
          </AppSheet>
          <div className="min-w-0 flex-1">
            <AppSearchInput
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              onClear={() => setQuery("")}
              clearLabel={t("category.clearSearch")}
              placeholder={t("category.searchIn", { name: node.name })}
              aria-label={t("category.searchIn", { name: node.name })}
              maxLength={100}
              className="h-10"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AppToggleButton
              look="pill"
              active={onlyFeatured}
              onClick={() => {
                setOnlyFeatured((v) => !v);
                setPage(1);
              }}
            >
              {t("category.onlyFeatured")}
            </AppToggleButton>
            <AppToggleButton
              look="pill"
              active={onlyPopular}
              onClick={() => {
                setOnlyPopular((v) => !v);
                setPage(1);
              }}
            >
              {t("category.onlyPopular")}
            </AppToggleButton>
          </div>
        </div>

        {showKinds && <AppTabs look="pill" aria-label={t("category.kind.label")} items={kinds} value={kind} onValueChange={setKind} />}

        {body}

        {initial.relatedNodes.length > 0 && overview && (
          <section aria-label={t("category.related")} className="space-y-3 border-t border-border/60 pt-6" data-testid="related-nodes">
            <h2 className="text-lg font-bold tracking-tight">{t("category.related")}</h2>
            <ChildGrid nodes={initial.relatedNodes} tone={tone} toolsLabel={toolsLabel} />
          </section>
        )}
      </div>
    </div>
  );
}
