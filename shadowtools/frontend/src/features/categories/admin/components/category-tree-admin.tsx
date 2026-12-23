/* Admin tree of categories, subcategories and groups: expand, reorder, activate, feature, add child, edit, move and delete. */
"use client";

import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, FolderInput, Pencil, Plus, Star, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { AppBadge } from "@/components/custom/app-badge";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { AppSwitch } from "@/components/custom/app-switch";
import { CategoryIcon } from "@/components/site/category-icon";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { CategoryNode } from "@/features/categories";

export interface TreeActions {
  expanded: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onAdd: (parent: CategoryNode) => void;
  onEdit: (node: CategoryNode) => void;
  onMove: (node: CategoryNode) => void;
  onDelete: (node: CategoryNode) => void;
  onReorder: (node: CategoryNode, direction: -1 | 1) => void;
  onActive: (node: CategoryNode, active: boolean) => void;
  onFeatured: (node: CategoryNode) => void;
  busyId: string;
}

const LEVEL_KEYS = ["admin.categories.levelCategory", "admin.categories.levelSubcategory", "admin.categories.levelGroup"] as const;

interface RowProps extends TreeActions {
  node: CategoryNode;
  index: number;
  count: number;
}

/** One node row followed by its children when expanded. */
function Row({ node, index, count, ...a }: RowProps) {
  const { t } = useOptionalI18n();
  const open = a.expanded.has(node.id);
  const busy = a.busyId === node.id;
  const hasKids = node.children.length > 0;
  return (
    <li
      role="treeitem"
      aria-expanded={hasKids ? open : undefined}
      aria-level={node.level + 1}
      aria-selected={false}
      data-testid={`admin-node-${node.slug}`}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-2 rounded-xl border border-transparent px-2 py-1.5 hover:border-border/70 hover:bg-muted/30",
          node.level === 0 && "bg-muted/20",
        )}
      >
        <span style={{ width: node.level * 20 }} aria-hidden="true" />
        {hasKids ? (
          <AppIconButton
            label={t(open ? "admin.categories.collapse" : "admin.categories.expand", { name: node.name })}
            onClick={() => a.onToggle(node.id)}
            className="h-7 w-7"
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </AppIconButton>
        ) : (
          <span className="inline-block h-7 w-7" aria-hidden="true" />
        )}
        <CategoryIcon name={node.icon} className="h-4 w-4 text-primary" />
        <span className="min-w-0 flex-1 basis-40">
          <span className="block truncate text-sm font-semibold">{node.name}</span>
          <span className="block truncate text-xs text-muted-foreground">/{node.path}</span>
        </span>
        <AppBadge variant="outline" className="text-[11px]">
          {t(LEVEL_KEYS[node.level])}
        </AppBadge>
        <span className="text-xs tabular-nums text-muted-foreground" title={t("admin.categories.countsHint")}>
          {t("admin.categories.counts", { tools: node.implementedTools, planned: node.plannedTools })}
        </span>
        <AppSwitch
          aria-label={t("admin.categories.activeToggle", { name: node.name })}
          checked={node.status === "ACTIVE"}
          disabled={busy}
          onCheckedChange={(v) => a.onActive(node, v)}
        />
        <AppIconButton
          label={t(node.featured ? "admin.categories.unfeature" : "admin.categories.feature", { name: node.name })}
          disabled={busy}
          onClick={() => a.onFeatured(node)}
          className="h-8 w-8"
        >
          <Star className={cn("h-4 w-4", node.featured && "fill-amber-400 text-amber-500")} />
        </AppIconButton>
        <div className="flex items-center gap-1">
          <ActionButton
            icon={<ArrowUp className="h-4 w-4" />}
            tooltip={t("admin.categories.moveUp")}
            disabled={busy || index === 0}
            onClick={() => a.onReorder(node, -1)}
          />
          <ActionButton
            icon={<ArrowDown className="h-4 w-4" />}
            tooltip={t("admin.categories.moveDown")}
            disabled={busy || index === count - 1}
            onClick={() => a.onReorder(node, 1)}
          />
          {node.level < 2 && (
            <ActionButton
              icon={<Plus className="h-4 w-4" />}
              tooltip={t(node.level === 0 ? "admin.categories.addSubcategory" : "admin.categories.addGroup")}
              onClick={() => a.onAdd(node)}
            />
          )}
          {node.level > 0 && (
            <ActionButton icon={<FolderInput className="h-4 w-4" />} tooltip={t("admin.categories.move")} onClick={() => a.onMove(node)} />
          )}
          <ActionButton icon={<Pencil className="h-4 w-4" />} tooltip={t("admin.categories.edit")} onClick={() => a.onEdit(node)} />
          <ActionButton
            icon={<Trash className="h-4 w-4" />}
            tooltip={t("admin.categories.delete")}
            variant="destructive"
            onClick={() => a.onDelete(node)}
          />
        </div>
      </div>
      {hasKids && open && <Nodes nodes={node.children} {...a} />}
    </li>
  );
}

/** A sibling list. */
function Nodes({ nodes, ...a }: TreeActions & { nodes: readonly CategoryNode[] }) {
  return (
    <ul role="group" className="space-y-1">
      {nodes.map((n, i) => (
        <Row key={n.id} node={n} index={i} count={nodes.length} {...a} />
      ))}
    </ul>
  );
}

/** The tree view of the admin categories screen. */
export function CategoryTreeAdmin({ tree, ...actions }: TreeActions & { tree: readonly CategoryNode[] }) {
  const { t } = useOptionalI18n();
  return (
    <div
      role="tree"
      aria-label={t("admin.categories.title")}
      className="rounded-2xl border border-border/80 bg-card p-2"
      data-testid="admin-category-tree"
    >
      <Nodes nodes={tree} {...actions} />
    </div>
  );
}
