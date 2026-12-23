/** Users table component (tables area). */
import { Edit, KeyRound, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { TableColumn } from "@/components/shared/common/data-table";
import { CustomAvatar } from "@/components/shared/avator/custom-avator";
import { mediaUrl } from "@/lib/media";
import { SignInPill } from "@/components/profile/sign-in-badges";
import { indexDisplay } from "@/utils/common/common";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { getRoleColor, getStatusColor } from "@/utils/styles/enum-style";
import { AdminUserResponseModel, AllUsersResponseModel } from "@/features/auth/users/store/models/response/users-response";

interface Options {
  /** Translator passed in by the screen (column factories are not components). */
  t: (key: string) => string;
  data: AllUsersResponseModel | null;
  currentUserId?: string;
  handlers: {
    handleEdit: (u: AdminUserResponseModel) => void;
    handleDelete: (u: AdminUserResponseModel) => void;
    handleResetPassword: (u: AdminUserResponseModel) => void;
  };
}

export const usersTableColumns = ({ t, data, currentUserId, handlers }: Options): TableColumn<AdminUserResponseModel>[] => [
  {
    key: "index",
    label: "#",
    render: (_, index) => <span className="font-medium">{indexDisplay(data?.pageNo || 1, data?.pageSize || 15, index + 1)}</span>,
  },
  {
    key: "user",
    label: t("admin.users.user"),
    render: (u) => (
      <div className="flex items-center gap-3">
        <CustomAvatar size="sm" name={u.fullName} imageUrl={mediaUrl(u.avatarUrl, "sm")} />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{u.fullName}</div>
          <div className="truncate text-xs text-muted-foreground">{u.email}</div>
        </div>
      </div>
    ),
  },
  { key: "signIn", label: t("admin.users.signIn"), render: (u) => <SignInPill user={u} /> },
  {
    key: "role",
    label: t("admin.common.role"),
    render: (u) => <span className={`text-sm ${getRoleColor(u.adminAccess)}`}>{u.roleName ?? u.role}</span>,
  },
  {
    key: "status",
    label: t("admin.common.status"),
    render: (u) => <span className={`text-sm ${getStatusColor(u.status)}`}>{u.status}</span>,
  },
  {
    key: "lastLoginAt",
    label: t("admin.users.lastLogin"),
    sortable: true,
    render: (u) => <span className="text-sm text-muted-foreground">{dateTimeFormat(u.lastLoginAt)}</span>,
  },
  {
    key: "createdAt",
    label: t("admin.users.joined"),
    sortable: true,
    render: (u) => <span className="text-sm text-muted-foreground">{dateTimeFormat(u.createdAt)}</span>,
  },
  {
    key: "actions",
    label: t("admin.common.actions"),
    render: (u) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={t("admin.users.edit")} onClick={() => handlers.handleEdit(u)} />
        <ActionButton
          icon={<KeyRound className="h-4 w-4" />}
          tooltip={u.id === currentUserId ? t("admin.users.resetOwn") : t("admin.users.reset")}
          onClick={() => handlers.handleResetPassword(u)}
          disabled={u.id === currentUserId}
        />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={u.id === currentUserId ? t("admin.users.deleteSelf") : t("admin.users.delete")}
          onClick={() => handlers.handleDelete(u)}
          variant="destructive"
          disabled={u.id === currentUserId}
        />
      </div>
    ),
  },
];
