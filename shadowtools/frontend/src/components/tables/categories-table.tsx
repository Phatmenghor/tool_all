/** Categories table component (tables area): one column set for categories, subcategories and groups. */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { AppLink } from "@/components/custom/app-link";
import type { TableColumn } from "@/components/shared/common/data-table";
import { CategoryIcon } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import type { CategorySummary } from "@/features/categories";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { getStatusColor } from "@/utils/styles/enum-style";

interface Options {
  /** Translator passed in by the screen (column factories are not components). */
  t: (key: string, values?: Record<string, string | number>) => string;
  /** 0 = categories, 1 = subcategories, 2 = groups (which have no children). */
  level: number;
  /** Adds a parent column with this name per row (the list of every subcategory). */
  parentName?: (c: CategorySummary) => string;
  handlers: {
    edit: (c: CategorySummary) => void;
    remove: (c: CategorySummary) => void;
  };
}

export const categoriesTableColumns = ({ t, level, parentName, handlers }: Options): TableColumn<CategorySummary>[] => {
  const hasChildren = level < 2;
  const childLabel = t(level === 0 ? "admin.categories.subcategories" : "admin.categories.groups");
  const parent: TableColumn<CategorySummary>[] = parentName
    ? [{ key: "parent", label: t("admin.categories.parent"), render: (c) => <span className="text-sm">{parentName(c)}</span> }]
    : [];
  const children: TableColumn<CategorySummary>[] = hasChildren
    ? [{ key: "childCount", label: childLabel, render: (c) => <span className="text-sm tabular-nums">{c.childCount ?? 0}</span> }]
    : [];
  return [
    {
      key: "name",
      label: t("admin.common.name"),
      sortable: true,
      render: (c) => (
        <div className="flex items-center gap-3" data-testid={`admin-node-${c.slug}`}>
          <CategoryIcon name={c.icon} className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0">
            {hasChildren ? (
              <AppLink href={ROUTES.DASHBOARD.CATEGORY(c.id)} className="block truncate text-sm font-medium hover:text-primary">
                {c.name}
              </AppLink>
            ) : (
              <div className="truncate text-sm font-medium">{c.name}</div>
            )}
            <div className="truncate text-xs text-muted-foreground">/{c.path}</div>
          </div>
        </div>
      ),
    },
    ...parent,
    ...children,
    {
      key: "tools",
      label: t("admin.categories.toolsLivePlanned"),
      render: (c) => (
        <span className="text-sm tabular-nums text-muted-foreground" title={t("admin.categories.countsHint")}>
          {t("admin.categories.counts", { tools: c.implementedTools, planned: c.plannedTools })}
        </span>
      ),
    },
    {
      key: "status",
      label: t("admin.common.status"),
      render: (c) => <span className={`text-sm ${getStatusColor(c.status === "ACTIVE" ? "ACTIVE" : "DRAFT")}`}>{c.status}</span>,
    },
    {
      key: "createdAt",
      label: t("admin.common.created"),
      sortable: true,
      render: (c) => <span className="text-sm text-muted-foreground">{dateTimeFormat(c.createdAt)}</span>,
    },
    {
      key: "actions",
      label: t("admin.common.actions"),
      render: (c) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={t("admin.categories.edit")} onClick={() => handlers.edit(c)} />
          <ActionButton
            icon={<Trash className="h-4 w-4" />}
            tooltip={t("admin.categories.delete")}
            variant="destructive"
            onClick={() => handlers.remove(c)}
          />
        </div>
      ),
    },
  ];
};
