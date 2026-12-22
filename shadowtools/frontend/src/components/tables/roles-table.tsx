/** Roles table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import { isStaffRole } from "@/lib/access";
import type { RoleModel } from "@/features/auth/users/hooks/use-roles";

export const rolesTableColumns = (h: { onEdit: (r: RoleModel) => void; onDelete: (r: RoleModel) => void }): TableColumn<RoleModel>[] => [
  {
    key: "name",
    label: "Name",
    render: (r) => (
      <span className="text-sm font-medium text-foreground">{r.name}</span>
    ),
  },
  {
    key: "code",
    label: "Code",
    render: (r) => (
      <span className="text-xs font-mono text-muted-foreground">{r.code}</span>
    ),
  },
  { key: "userCount", label: "Users", render: (r) => <span className="text-sm">{r.userCount}</span> },
  { key: "createdAt", label: "Created", sortable: true, render: (r) => <span className="text-sm text-muted-foreground">{dateTimeFormat(r.createdAt)}</span> },
  {
    key: "actions",
    label: "Actions",
    render: (r) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip="Edit role" onClick={() => h.onEdit(r)} />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={!isStaffRole(r.code) ? "The customer role cannot be deleted" : "Delete role"}
          variant="destructive"
          disabled={!isStaffRole(r.code)}
          onClick={() => h.onDelete(r)}
        />
      </div>
    ),
  },
];
