/* Left navigation tree of the category pages: categories, the open category's subcategories and the open subcategory's groups. */
"use client";

import { useMemo, useState } from "react";
import { AppLink } from "@/components/custom/app-link";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { CategoryIconBadge } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { filterTree } from "@/lib/category-path";
import { cn } from "@/lib/utils";
import type { CategoryNode } from "@/features/categories";

export interface CategoryTreeNavProps {
  tree: readonly CategoryNode[];
  /** Path of the open node ("a/b"); empty on the categories index. */
  activePath?: string;
  /** Called after a link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  className?: string;
}

const count = (n: CategoryNode) => n.implementedTools;

/** One link row with the tool count. */
function Row({ node, depth, active, onNavigate }: { node: CategoryNode; depth: number; active: boolean; onNavigate?: () => void }) {
  return (
    <AppLink
      href={ROUTES.PUBLIC.CATEGORY(node.path)}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      data-testid={`tree-link-${node.slug}`}
      className={cn(
        "flex min-h-[var(--control-md)] items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm transition-colors hover:bg-muted coarse:min-h-[var(--touch-target)]",
        depth === 0 && "font-medium",
        active ? "bg-selected font-medium text-selected-foreground" : "text-foreground",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {depth === 0 && (
          <CategoryIconBadge
            name={node.icon}
            path={node.path || node.slug}
            className="grid size-8 shrink-0 place-items-center rounded-lg"
            iconClassName="size-[1.125rem]"
            compact
          />
        )}
        <span className="min-w-0 break-words leading-snug">{node.name}</span>
      </span>
      <span className={cn("shrink-0 text-xs tabular-nums", active ? "text-selected-foreground" : "text-muted-foreground")}>
        {count(node)}
      </span>
    </AppLink>
  );
}

/** Renders the tree, opening only the branch of the active node (or every match while searching). */
export function CategoryTreeNav({ tree, activePath = "", onNavigate, className }: CategoryTreeNavProps) {
  const { t } = useOptionalI18n();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => filterTree(tree, query), [tree, query]);
  const open = (n: CategoryNode) => Boolean(query.trim()) || activePath === n.path || activePath.startsWith(`${n.path}/`);

  return (
    <nav aria-label={t("category.treeLabel")} className={cn("space-y-3", className)}>
      <AppSearchInput
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onClear={() => setQuery("")}
        clearLabel={t("category.clearSearch")}
        placeholder={t("category.searchCategories")}
        aria-label={t("category.searchCategories")}
        className="h-11 text-sm"
      />
      {shown.length === 0 ? (
        <p className="px-2 text-sm text-muted-foreground">{t("category.noCategoryFound")}</p>
      ) : (
        <ul className="space-y-1">
          {shown.map((c) => (
            <li key={c.id}>
              <Row node={c} depth={0} active={activePath === c.path} onNavigate={onNavigate} />
              {open(c) && c.children.length > 0 && (
                <ul className="ml-4 mt-0.5 space-y-0.5 border-l border-border/60 pl-2">
                  {c.children.map((s) => (
                    <li key={s.id}>
                      <Row node={s} depth={1} active={activePath === s.path} onNavigate={onNavigate} />
                      {open(s) && s.children.length > 0 && (
                        <ul className="ml-3 mt-0.5 space-y-0.5 border-l border-border/60 pl-2">
                          {s.children.map((g) => (
                            <li key={g.id}>
                              <Row node={g} depth={2} active={activePath === g.path} onNavigate={onNavigate} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
