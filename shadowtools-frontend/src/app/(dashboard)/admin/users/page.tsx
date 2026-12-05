"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { ROUTES } from "@/constants/app-routes/routes";
import { STATUS_FILTER } from "@/constants/filters";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRoles } from "@/redux/features/users/hooks/use-roles";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { useUsersState } from "@/redux/features/users/store/state/users-state";
import { deleteUserService, fetchAllUsersService } from "@/redux/features/users/store/thunks/users-thunks";
import { setFilters, setPageNo, setSearchFilter } from "@/redux/features/users/store/slice/users-slice";
import { usersTableColumns } from "@/components/tables/users-table";
import { AdminUserResponseModel } from "@/redux/features/users/store/models/response/users-response";
import { UserFilters } from "@/redux/features/users/store/models/type/users-type";
import UserModal from "@/redux/features/users/components/user-modal";
import { ResetPasswordModal } from "@/redux/features/users/components/reset-password-modal";
import { UserDetailModal } from "@/redux/features/users/components/user-detail-modal";

export default function UsersPage() {
  const { data, content, isLoading, filters, operations, pagination, dispatch } = useUsersState();
  const { currentUser } = useAuthState();
  const { roleFilterOptions } = useRoles();
  const { t } = useOptionalI18n();
  const authOptions = useMemo(() => [
    { value: "ALL", label: t("signIn.filterAll") },
    { value: "LOCAL", label: t("signIn.email") },
    { value: "GOOGLE", label: t("signIn.google") },
    { value: "BOTH", label: t("signIn.both") },
  ], [t]);
  const [viewing, setViewing] = useState<AdminUserResponseModel | null>(null);
  const [resetting, setResetting] = useState<AdminUserResponseModel | null>(null);

  const page = useCrudListPage<AdminUserResponseModel, UserFilters>({
    baseRoute: ROUTES.DASHBOARD.USERS,
    filters,
    pagination,
    contentLength: content.length,
    dispatch,
    setPageNo,
    fetchList: (f, search) =>
      dispatch(
        fetchAllUsersService({
          search,
          pageNo: f.pageNo,
          role: f.role === "ALL" ? undefined : f.role,
          status: f.status === "ALL" ? undefined : f.status,
          authProvider: f.authProvider === "ALL" ? undefined : f.authProvider,
        })
      ),
    deps: [filters.role, filters.status, filters.authProvider],
    remove: (id) => dispatch(deleteUserService(id)).unwrap(),
    itemLabel: (u) => u.displayName,
    entityName: "User",
  });

  const columns = useMemo(
    () => usersTableColumns({ data, currentUserId: currentUser?.id, handlers: { handleEdit: page.handlers.openEdit, handleDelete: page.handlers.openDelete, handleResetPassword: setResetting } }),
    [data, currentUser?.id, page.handlers]
  );

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <div className="space-y-4">
        <CardHeaderSection
          breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Users", href: "" }]}
          title="Users"
          searchValue={filters.search}
          searchPlaceholder="Search by name or email..."
          buttonTooltip="Create a user (e.g. an editor)"
          buttonIcon={<Plus className="w-3 h-3" />}
          buttonText="New"
          onSearchChange={(e) => dispatch(setSearchFilter(e.target.value))}
          openModal={page.handlers.openCreate}
          customSelect={
            <div className="flex gap-2">
              <CustomSelect label="Role" options={roleFilterOptions} value={filters.role} onValueChange={(v) => dispatch(setFilters({ role: v }))} />
              <CustomSelect label="Status" options={STATUS_FILTER} value={filters.status} onValueChange={(v) => dispatch(setFilters({ status: v }))} />
              <CustomSelect label={t("signIn.filterLabel")} options={authOptions} value={filters.authProvider} onValueChange={(v) => dispatch(setFilters({ authProvider: v }))} />
            </div>
          }
        />
        <DataTableWithPagination
          tableTitle="Users"
          totalElements={pagination.totalElements}
          data={content}
          columns={columns}
          loading={isLoading}
          emptyMessage="No users found"
          getRowKey={(u) => u.id}
          currentPage={filters.pageNo}
          totalPages={pagination.totalPages}
          onPageChange={page.handlePageChange}
          onView={setViewing}
        />
      </div>

      <UserDetailModal user={viewing} onClose={() => setViewing(null)} onEdit={(u) => { setViewing(null); page.handlers.openEdit(u); }} />
      <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />
      <UserModal isOpen={page.modal.isOpen} onClose={page.handlers.closeModal} userId={page.modal.id} mode={page.modal.mode} />
      <DeleteConfirmationModal
        isOpen={page.del.isOpen}
        onClose={page.handlers.closeDelete}
        onDelete={page.confirmDelete}
        title="Delete User"
        description="The user will lose access immediately. Their favourites and history are kept."
        itemName={page.del.item?.email}
        isSubmitting={page.isDeleting || operations.isDeleting}
      />
    </div>
  );
}
