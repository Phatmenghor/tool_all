/** Settings table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import type { SiteSetting } from "@/features/catalogs/admin/store/thunks/admin-thunks";

export const settingsTableColumns = (h: {
  onEdit: (s: SiteSetting) => void;
  onDelete: (s: SiteSetting) => void;
}): TableColumn<SiteSetting>[] => [
  {
    key: "setting",
    label: "Setting",
    render: (s) => (
      <div>
        <div className="text-sm font-medium">{s.key}</div>
        <div className="text-xs text-muted-foreground">{s.description}</div>
      </div>
    ),
  },
  {
    key: "value",
    label: "Value",
    truncate: true,
    maxWidth: "320px",
    render: (s) => <span className="text-sm">{s.value || <span className="text-muted-foreground">Not set</span>}</span>,
  },
  {
    key: "createdAt",
    label: "Created",
    sortable: true,
    render: (s) => <span className="text-sm text-muted-foreground">{dateTimeFormat(s.createdAt)}</span>,
  },
  {
    key: "actions",
    label: "Actions",
    render: (s) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip="Edit setting" onClick={() => h.onEdit(s)} />
        <ActionButton icon={<Trash className="h-4 w-4" />} tooltip="Delete setting" variant="destructive" onClick={() => h.onDelete(s)} />
      </div>
    ),
  },
];
