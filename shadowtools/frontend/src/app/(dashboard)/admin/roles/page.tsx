/* Roles: API search + New, table (# / view / edit / delete). */
"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { rolesTableColumns } from "@/components/tables";
import { ROUTES } from "@/constants/app-routes/routes";
import { useServerList } from "@/hooks/use-server-list";
import { getErrorMessage } from "@/lib/errors";
import { axiosClientWithAuth } from "@/utils/axios";
import type { RoleModel, RolePayload } from "@/features/auth/users/hooks/use-roles";
import RoleModal from "@/features/auth/users/components/role-modal";

const API = "/api/v1/admin/roles";

export default function AdminRolesPage() {
  const list = useServerList<RoleModel>({ endpoint: `${API}/all` });
  const editing = list.ui.action === "edit" ? (list.items.find((r) => r.id === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;
  const [deleting, setDeleting] = useState<RoleModel | null>(null);

  const columns = useMemo(() => rolesTableColumns({ onEdit: (r) => list.openAction("edit", r.id), onDelete: setDeleting }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (payload: RolePayload, id?: string) => {
    if (id) await axiosClientWithAuth.put(`${API}/${id}`, payload);
    else await axiosClientWithAuth.post(API, payload);
    list.reload();
  };

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: "Dashboard", href: ROUTES.DASHBOARD.INDEX },
          { label: "Roles", href: "" },
        ]}
        title="Roles"
        searchValue={list.search}
        searchPlaceholder="Search roles..."
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText="New"
        buttonTooltip="Create a role"
        buttonIcon={<Plus className="h-4 w-4" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
      />
      <DataTableWithPagination
        tableTitle="Roles"
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage="No roles found"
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
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete role"
        description="This role will be removed. Roles that still have users cannot be deleted."
        itemName={deleting?.name}
        onDelete={async () => {
          try {
            await axiosClientWithAuth.delete(`${API}/${deleting!.id}`);
            showToast.success("Role deleted successfully");
            list.reload();
          } catch (e) {
            showToast.error(getErrorMessage(e, "Could not delete role"));
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
