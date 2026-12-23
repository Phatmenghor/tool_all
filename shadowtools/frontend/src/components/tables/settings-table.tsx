/** Settings table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import type { SiteSetting } from "@/features/categories/admin/store/thunks/admin-thunks";

/** Translator passed in by the screen (column factories are not components). */
type T = (key: string) => string;

export const settingsTableColumns = (h: {
  t: T;
  onEdit: (s: SiteSetting) => void;
  onDelete: (s: SiteSetting) => void;
}): TableColumn<SiteSetting>[] => [
  {
    key: "setting",
    label: h.t("admin.settings.setting"),
    render: (s) => (
      <div>
        <div className="text-sm font-medium">{s.key}</div>
        <div className="text-xs text-muted-foreground">{s.description}</div>
      </div>
    ),
  },
  {
    key: "value",
    label: h.t("admin.settings.value"),
    truncate: true,
    maxWidth: "320px",
    render: (s) => (
      <span className="text-sm">{s.value || <span className="text-muted-foreground">{h.t("admin.common.notSet")}</span>}</span>
    ),
  },
  {
    key: "createdAt",
    label: h.t("admin.common.created"),
    sortable: true,
    render: (s) => <span className="text-sm text-muted-foreground">{dateTimeFormat(s.createdAt)}</span>,
  },
  {
    key: "actions",
    label: h.t("admin.common.actions"),
    render: (s) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={h.t("admin.settings.edit")} onClick={() => h.onEdit(s)} />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={h.t("admin.settings.delete")}
          variant="destructive"
          onClick={() => h.onDelete(s)}
        />
      </div>
    ),
  },
];
