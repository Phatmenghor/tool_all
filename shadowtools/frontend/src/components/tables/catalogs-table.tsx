/** Catalogs table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import { CatalogIcon } from "@/components/site/catalog-icon";
import { getStatusColor } from "@/utils/styles/enum-style";
import type { CatalogSummary } from "@/features/catalogs";

/** Translator passed in by the screen (column factories are not components). */
type T = (key: string) => string;

export const catalogsTableColumns = (h: {
  t: T;
  onEdit: (c: CatalogSummary) => void;
  onDelete: (c: CatalogSummary) => void;
}): TableColumn<CatalogSummary>[] => [
  {
    key: "name",
    label: h.t("admin.common.name"),
    render: (c) => (
      <span className="flex items-center gap-2 text-sm font-medium">
        <CatalogIcon name={c.icon} className="h-4 w-4 text-primary" />
        {c.name}
      </span>
    ),
  },
  { key: "slug", label: h.t("admin.common.slug"), render: (c) => <span className="text-sm text-muted-foreground">/{c.slug}</span> },
  {
    key: "tools",
    label: h.t("admin.catalogs.toolsLivePlanned"),
    render: (c) => (
      <span className="text-sm font-medium">
        {c.implementedTools} / {c.plannedTools}
      </span>
    ),
  },
  {
    key: "status",
    label: h.t("admin.common.status"),
    render: (c) => (
      <span className={`text-sm ${getStatusColor(c.status === "ACTIVE" ? "ACTIVE" : c.status === "PLANNED" ? "DRAFT" : "INACTIVE")}`}>
        {c.status}
      </span>
    ),
  },
  {
    key: "createdAt",
    label: h.t("admin.common.created"),
    sortable: true,
    render: (c) => <span className="text-sm text-muted-foreground">{dateTimeFormat(c.createdAt)}</span>,
  },
  {
    key: "actions",
    label: h.t("admin.common.actions"),
    render: (c) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={h.t("admin.catalogs.edit")} onClick={() => h.onEdit(c)} />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={h.t("admin.catalogs.delete")}
          variant="destructive"
          onClick={() => h.onDelete(c)}
        />
      </div>
    ),
  },
];
