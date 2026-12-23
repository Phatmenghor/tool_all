/* Roles screen: API search + New, table (# / view / edit / delete). */
"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { rolesTableColumns } from "@/components/tables";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useDeleteConfirm } from "@/features/common/hooks/use-delete-confirm";
import { useServerList } from "@/hooks/use-server-list";
import { createRole, deleteRole, ROLES_LIST_ENDPOINT, updateRole } from "../services/roles.service";
import type { RoleModel, RolePayload } from "../store/models/type/roles-type";
import RoleModal from "./role-modal";

/** Admin roles list with create / edit / delete. */
export function RolesScreen() {
  const { t } = useOptionalI18n();
  const list = useServerList<RoleModel>({ endpoint: ROLES_LIST_ENDPOINT });
  const editing = list.ui.action === "edit" ? (list.items.find((r) => r.id === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;

  const del = useDeleteConfirm<RoleModel>({
    remove: (r) => deleteRole(r.id),
    onDeleted: list.reload,
    successMessage: t("admin.roles.deleted"),
    failureMessage: t("admin.roles.deleteFailed"),
  });

  const columns = useMemo(() => rolesTableColumns({ t, onEdit: (r) => list.openAction("edit", r.id), onDelete: del.setDeleting }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (payload: RolePayload, id?: string) => {
    if (id) await updateRole(id, payload);
    else await createRole(payload);
    list.reload();
  };

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("admin.roles.title"), href: "" },
        ]}
        title={t("admin.roles.title")}
        searchValue={list.search}
        searchPlaceholder={t("admin.roles.search")}
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText={t("admin.common.new")}
        buttonTooltip={t("admin.roles.create")}
        buttonIcon={<Plus className="h-4 w-4" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
      />

      <DataTableWithPagination
        tableTitle={t("admin.roles.title")}
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage={t("admin.roles.empty")}
        getRowKey={(r) => r.id}
        currentPage={list.page}
        totalPages={list.totalPages}
        pageSize={list.pageSize}
        onPageSizeChange={list.setPageSize}
        onPageChange={list.setPage}
        viewKey={list.ui.action === "view" ? (list.ui.id ?? null) : null}
        onViewKeyChange={(k) => (k ? list.openAction("view", k) : list.closeAction())}
        onEditRow={(r) => list.openAction("edit", r.id)}
        {...list.sortProps}
      />

      <RoleModal isOpen={modalOpen} role={editing} onClose={list.closeAction} onSave={save} />

      <DeleteConfirmationModal
        isOpen={!!del.deleting}
        onClose={() => del.setDeleting(null)}
        title={t("admin.roles.deleteTitle")}
        description={t("admin.roles.deleteDescription")}
        itemName={del.deleting?.name}
        onDelete={del.confirm}
      />
    </div>
  );
}
