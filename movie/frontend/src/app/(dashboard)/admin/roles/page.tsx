/* Roles: API search + New, table (# / view / edit / delete). */
"use client";

import { PageSkeleton } from "@/components/shared/common/page-skeleton";
import { useI18n } from "@/context/i18n-provider";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { ROUTES } from "@/constants/app-routes/routes";
import RoleModal from "@/redux/features/users/components/role-modal";
import {
  rolesTableColumns,
  useRolesState,
  fetchAllRolesService,
  deleteRoleService,
  ROLE_DEFAULT_FILTERS,
  hydrateFilters,
  setPageNo,
  setPageSize,
  setSearchFilter,
  createRoleService,
  updateRoleService,
  type RolePayload,
} from "@/features/roles";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";

export default function AdminRolesPage() {
  const { t, formatDate } = useI18n();
  const { content, data, isLoading, error, filters, pagination, dispatch } = useRolesState();
  const page = useCrudListPage({
    baseRoute: "/admin/roles",
    filters,
    defaults: ROLE_DEFAULT_FILTERS,
    hydrateFilters,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo,
    fetchList: ({ pageNo, pageSize }, search, sort) =>
      dispatch(fetchAllRolesService({ pageNo, pageSize, search, ...sort })),
    remove: (id) => dispatch(deleteRoleService(id)).unwrap(),
    itemLabel: (row) => row.name,
    entityName: t("roles.role"),
  });
  const columns = rolesTableColumns({
    t,
    formatDate,
    onEdit: page.handlers.openEdit,
    onDelete: page.handlers.openDelete,
  });
  const editing = content.find((row) => row.id === page.modal.id);
  const save = async (payload: RolePayload, id?: string) => {
    if (id) await dispatch(updateRoleService({ roleId: id, roleData: payload })).unwrap();
    else await dispatch(createRoleService(payload)).unwrap();
    page.reload();
  };

  if (isLoading && !data && !filters.search) return <PageSkeleton />;

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("navigation.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("roles.title"), href: "" },
        ]}
        title={t("roles.title")}
        searchValue={filters.search}
        searchPlaceholder={t("roles.search")}
        onSearchChange={(e) => dispatch(setSearchFilter(e.target.value))}
        buttonText={t("common.new")}
        buttonTooltip={t("roles.create")}
        buttonIcon={<Plus className="h-4 w-4" />}
        openModal={page.handlers.openCreate}
        {...page.headerProps}
      />
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <DataTableWithPagination
        tableTitle={t("roles.title")}
        totalElements={pagination.totalElements}
        data={content}
        columns={columns}
        loading={isLoading}
        emptyMessage={t("roles.empty")}
        getRowKey={(r) => r.id}
        currentPage={filters.pageNo}
        totalPages={pagination.totalPages}
        pageSize={filters.pageSize}
        onPageSizeChange={(size) => dispatch(setPageSize(size))}
        onPageChange={page.handlePageChange}
        viewKey={page.ui.action === "view" ? (page.ui.id ?? null) : null}
        onViewKeyChange={(k) =>
          k ? page.handlers.openAction("view", k) : page.handlers.closeAction()
        }
        onEditRow={page.handlers.openEdit}
        {...page.sortProps}
      />
      <RoleModal
        isOpen={page.ui.action === "create" || !!editing}
        role={editing ?? null}
        onClose={page.handlers.closeAction}
        onSave={save}
      />
      <DeleteConfirmationModal
        isOpen={page.del.isOpen}
        onClose={page.handlers.closeDelete}
        title={t("roles.delete")}
        description={t("roles.deleteHint")}
        itemName={page.del.item?.name}
        onDelete={page.confirmDelete}
        isSubmitting={page.isDeleting}
      />
    </div>
  );
}
