/** Roles table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import { isStaffRole } from "@/lib/access";
import type { RoleModel } from "@/features/auth/users/hooks/use-roles";

/** Translator passed in by the screen (column factories are not components). */
type T = (key: string) => string;

export const rolesTableColumns = (h: {
  t: T;
  onEdit: (r: RoleModel) => void;
  onDelete: (r: RoleModel) => void;
}): TableColumn<RoleModel>[] => [
  {
    key: "name",
    label: h.t("admin.common.name"),
    render: (r) => <span className="text-sm font-medium text-foreground">{r.name}</span>,
  },
  {
    key: "code",
    label: h.t("admin.common.code"),
    render: (r) => <span className="font-mono text-xs text-muted-foreground">{r.code}</span>,
  },
  { key: "userCount", label: h.t("admin.roles.users"), render: (r) => <span className="text-sm">{r.userCount}</span> },
  {
    key: "createdAt",
    label: h.t("admin.common.created"),
    sortable: true,
    render: (r) => <span className="text-sm text-muted-foreground">{dateTimeFormat(r.createdAt)}</span>,
  },
  {
    key: "actions",
    label: h.t("admin.common.actions"),
    render: (r) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={h.t("admin.roles.edit")} onClick={() => h.onEdit(r)} />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={!isStaffRole(r.code) ? h.t("admin.roles.customerLocked") : h.t("admin.roles.delete")}
          variant="destructive"
          disabled={!isStaffRole(r.code)}
          onClick={() => h.onDelete(r)}
        />
      </div>
    ),
  },
];
