import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { Badge } from "@/components/ui/badge";
import { TableColumn } from "@/components/shared/common/data-table";
import { CustomAvatar } from "@/components/shared/avator/custom-avator";
import { indexDisplay } from "@/utils/common/common";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { getStatusColor, getUserRoleColor } from "@/utils/styles/enum-style";
import { AdminUserResponseModel, AllUsersResponseModel } from "../store/models/response/users-response";

interface Options {
  data: AllUsersResponseModel | null;
  currentUserId?: string;
  handlers: { handleEdit: (u: AdminUserResponseModel) => void; handleDelete: (u: AdminUserResponseModel) => void };
}

export const usersTableColumns = ({ data, currentUserId, handlers }: Options): TableColumn<AdminUserResponseModel>[] => [
  {
    key: "index",
    label: "#",
    render: (_, index) => <span className="font-medium">{indexDisplay(data?.pageNo || 1, data?.pageSize || 15, index + 1)}</span>,
  },
  {
    key: "user",
    label: "User",
    render: (u) => (
      <div className="flex items-center gap-3">
        <CustomAvatar size="sm" name={u.displayName} imageUrl={u.avatarUrl ?? undefined} />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{u.displayName}</div>
          <div className="truncate text-xs text-muted-foreground">{u.email}</div>
        </div>
      </div>
    ),
  },
  { key: "role", label: "Role", render: (u) => <Badge variant="outline" className={getUserRoleColor(u.role)}>{u.role}</Badge> },
  { key: "plan", label: "Plan", render: (u) => <Badge variant="secondary">{u.plan}</Badge> },
  { key: "status", label: "Status", render: (u) => <Badge variant="outline" className={getStatusColor(u.status)}>{u.status}</Badge> },
  { key: "lastLoginAt", label: "Last login", render: (u) => <span className="text-sm text-muted-foreground">{dateTimeFormat(u.lastLoginAt)}</span> },
  { key: "createdAt", label: "Joined", render: (u) => <span className="text-sm text-muted-foreground">{dateTimeFormat(u.createdAt)}</span> },
  {
    key: "actions",
    label: "Actions",
    render: (u) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="w-4 h-4" />} tooltip="Edit user" onClick={() => handlers.handleEdit(u)} />
        <ActionButton
          icon={<Trash className="w-4 h-4" />}
          tooltip={u.id === currentUserId ? "You cannot delete yourself" : "Delete user"}
          onClick={() => handlers.handleDelete(u)}
          variant="destructive"
          disabled={u.id === currentUserId}
        />
      </div>
    ),
  },
];
