"use client";

/** Page for the admin/users route. */
import { useMemo } from "react";
import { Plus } from "lucide-react";
import { ROUTES } from "@/constants/app-routes/routes";
import { getStatusFilter } from "@/constants/filters";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRoles } from "@/features/auth/users/hooks/use-roles";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { USER_DEFAULT_FILTERS } from "@/features/auth/users/store/slice/users-slice";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { useUsersState } from "@/features/auth/users/store/state/users-state";
import { deleteUserService, fetchAllUsersService } from "@/features/auth/users/store/thunks/users-thunks";
import { hydrateFilters, setFilters, setPageNo, setPageSize, setSearchFilter } from "@/features/auth/users/store/slice/users-slice";
import { usersTableColumns } from "@/components/tables/users-table";
import { AdminUserResponseModel } from "@/features/auth/users/store/models/response/users-response";
import { UserFilters } from "@/features/auth/users/store/models/type/users-type";
import UserModal from "@/features/auth/users/components/user-modal";
import { ResetPasswordModal } from "@/features/auth/users/components/reset-password-modal";
import { UserDetailModal } from "@/features/auth/users/components/user-detail-modal";

/** The users screen (rendered by its route). */
export function UsersScreen() {
  const { data, content, isLoading, filters, operations, pagination, dispatch } = useUsersState();
  const { currentUser } = useAuthState();
  const { roleFilterOptions } = useRoles();
  const { t } = useOptionalI18n();
  const authOptions = useMemo(
    () => [
      { value: "ALL", label: t("signIn.filterAll") },
      { value: "LOCAL", label: t("signIn.email") },
      { value: "GOOGLE", label: t("signIn.google") },
      { value: "BOTH", label: t("signIn.both") },
    ],
    [t],
  );

  const page = useCrudListPage<AdminUserResponseModel, UserFilters>({
    filters,
    defaults: USER_DEFAULT_FILTERS,
    hydrateFilters,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo,
    fetchList: (f, search, sort) =>
      dispatch(
        fetchAllUsersService({
          search,
          pageNo: f.pageNo,
          pageSize: f.pageSize,
          role: f.role === "ALL" ? undefined : f.role,
          status: f.status === "ALL" ? undefined : f.status,
          authProvider: f.authProvider === "ALL" ? undefined : f.authProvider,
          ...sort,
        }),
      ),
    remove: (id) => dispatch(deleteUserService(id)).unwrap(),
    itemLabel: (u) => u.fullName,
    entityName: t("entities.userTitle"),
  });

  const viewing = page.ui.action === "view" ? (content.find((u) => u.id === page.ui.id) ?? null) : null;
  const resetting = page.ui.action === "resetPassword" ? (content.find((u) => u.id === page.ui.id) ?? null) : null;

  const columns = useMemo(
    () =>
      usersTableColumns({
        t,
        data,
        currentUserId: currentUser?.id,
        handlers: {
          handleEdit: page.handlers.openEdit,
          handleDelete: page.handlers.openDelete,
          handleResetPassword: (u) => page.handlers.openAction("resetPassword", u.id),
        },
      }),
    [t, data, currentUser?.id, page.handlers],
  );

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <div className="space-y-4">
        <CardHeaderSection
          breadcrumbs={[
            { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
            { label: t("admin.users.title"), href: "" },
          ]}
          title={t("admin.users.title")}
          searchValue={filters.search}
          searchPlaceholder={t("admin.users.search")}
          buttonTooltip={t("admin.users.create")}
          buttonIcon={<Plus className="h-3 w-3" />}
          buttonText={t("admin.common.new")}
          onSearchChange={(e) => dispatch(setSearchFilter(e.target.value))}
          {...page.headerProps}
          openModal={page.handlers.openCreate}
          customSelect={
            <>
              <CustomSelect
                label={t("admin.common.role")}
                options={roleFilterOptions}
                value={filters.role}
                onValueChange={(v) => dispatch(setFilters({ role: v }))}
              />
              <CustomSelect
                label={t("admin.common.status")}
                options={getStatusFilter(t)}
                value={filters.status}
                onValueChange={(v) => dispatch(setFilters({ status: v }))}
              />
              <CustomSelect
                label={t("signIn.filterLabel")}
                options={authOptions}
                value={filters.authProvider}
                onValueChange={(v) => dispatch(setFilters({ authProvider: v }))}
              />
            </>
          }
        />
        <DataTableWithPagination
          tableTitle={t("admin.users.title")}
          totalElements={pagination.totalElements}
          data={content}
          columns={columns}
          loading={isLoading}
          emptyMessage={t("admin.users.empty")}
          getRowKey={(u) => u.id}
          pageSize={filters.pageSize}
          onPageSizeChange={(n) => dispatch(setPageSize(n))}
          currentPage={filters.pageNo}
          totalPages={pagination.totalPages}
          onPageChange={page.handlePageChange}
          onView={(u) => page.handlers.openAction("view", u.id)}
          {...page.sortProps}
        />
      </div>

      <UserDetailModal user={viewing} onClose={page.handlers.closeAction} onEdit={(u) => page.handlers.openEdit(u)} />
      <ResetPasswordModal user={resetting} onClose={page.handlers.closeAction} />
      <UserModal isOpen={page.modal.isOpen} onClose={page.handlers.closeModal} userId={page.modal.id} mode={page.modal.mode} />
      <DeleteConfirmationModal
        isOpen={page.del.isOpen}
        onClose={page.handlers.closeDelete}
        onDelete={page.confirmDelete}
        title={t("admin.users.deleteTitle")}
        description={t("admin.users.deleteDescription")}
        itemName={page.del.item?.email}
        isSubmitting={page.isDeleting || operations.isDeleting}
      />
    </div>
  );
}
