import { Edit, KeyRound, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { TableColumn } from "@/components/shared/common/data-table";
import { CustomAvatar } from "@/components/shared/avator/custom-avator";
import { resolveImageUrl } from "@/lib/files";
import { SignInPill, VerifiedMark } from "@/components/profile/sign-in-badges";
import { indexDisplay } from "@/utils/common/common";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { getRoleColor, getStatusColor } from "@/utils/styles/enum-style";
import { AdminUserResponseModel, AllUsersResponseModel } from "@/redux/features/users/store/models/response/users-response";

interface Options {
  data: AllUsersResponseModel | null;
  currentUserId?: string;
  handlers: { handleEdit: (u: AdminUserResponseModel) => void; handleDelete: (u: AdminUserResponseModel) => void; handleResetPassword: (u: AdminUserResponseModel) => void };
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
        <CustomAvatar size="sm" name={u.displayName} imageUrl={resolveImageUrl(u.avatarUrl, "thumb")} />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{u.displayName}</div>
          <div className="flex items-center gap-1 truncate text-xs text-muted-foreground"><span className="truncate">{u.email}</span><VerifiedMark verified={u.emailVerified} /></div>
        </div>
      </div>
    ),
  },
  { key: "signIn", label: "Sign-in", render: (u) => <SignInPill user={u} /> },
  { key: "role", label: "Role", render: (u) => <span className={`text-sm ${getRoleColor(u.adminAccess)}`}>{u.roleName ?? u.role}</span> },
  { key: "status", label: "Status", render: (u) => <span className={`text-sm ${getStatusColor(u.status)}`}>{u.status}</span> },
  { key: "lastLoginAt", label: "Last login", render: (u) => <span className="text-sm text-muted-foreground">{dateTimeFormat(u.lastLoginAt)}</span> },
  { key: "createdAt", label: "Joined", render: (u) => <span className="text-sm text-muted-foreground">{dateTimeFormat(u.createdAt)}</span> },
  {
    key: "actions",
    label: "Actions",
    render: (u) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="w-4 h-4" />} tooltip="Edit user" onClick={() => handlers.handleEdit(u)} />
        <ActionButton
          icon={<KeyRound className="w-4 h-4" />}
          tooltip={u.id === currentUserId ? "Use Change password in your profile" : "Reset password"}
          onClick={() => handlers.handleResetPassword(u)}
          disabled={u.id === currentUserId}
        />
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
