/* Settings: API search + New, table (# / view / edit / delete). */
"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { SettingModal } from "@/components/admin/setting-modal";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { settingsTableColumns } from "@/components/tables";
import { ROUTES } from "@/constants/app-routes/routes";
import { useServerList } from "@/hooks/use-server-list";
import { getErrorMessage } from "@/lib/errors";
import { axiosClientWithAuth } from "@/utils/axios";
import type { SiteSetting } from "@/features/catalogs/admin/store/thunks/admin-thunks";

const API = "/api/v1/admin/settings";

export default function AdminSettingsPage() {
  const list = useServerList<SiteSetting>({ endpoint: `${API}/all`, idKey: "key" });
  const editing = list.ui.action === "edit" ? (list.items.find((x) => x.key === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;
  const [deleting, setDeleting] = useState<SiteSetting | null>(null);

  const columns = useMemo(() => settingsTableColumns({ onEdit: (s) => list.openAction("edit", s.key), onDelete: setDeleting }), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: "Dashboard", href: ROUTES.DASHBOARD.INDEX },
          { label: "Settings", href: "" },
        ]}
        title="Settings"
        searchValue={list.search}
        searchPlaceholder="Search settings..."
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText="New"
        buttonTooltip="Create a setting"
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
      />
      <DataTableWithPagination
        tableTitle="Settings"
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage="No settings found"
        getRowKey={(s) => s.key}
        currentPage={list.page}
        totalPages={list.totalPages}
        pageSize={list.pageSize}
        onPageSizeChange={list.setPageSize}
        onPageChange={list.setPage}
        viewKey={list.ui.action === "view" ? (list.ui.id ?? null) : null}
        onViewKeyChange={(k) => (k ? list.openAction("view", k) : list.closeAction())}
        onEditRow={(r) => list.openAction("edit", r.key)}
        {...list.sortProps}
      />
      <SettingModal
        open={modalOpen}
        setting={editing}
        onClose={list.closeAction}
        onSave={async (payload, isCreate) => {
          if (isCreate) await axiosClientWithAuth.post(API, payload);
          else await axiosClientWithAuth.put(`${API}/${payload.key}`, { value: payload.value, description: payload.description });
          list.reload();
        }}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete setting"
        description="The site falls back to its default behaviour for this setting."
        itemName={deleting?.key}
        onDelete={async () => {
          try {
            await axiosClientWithAuth.delete(`${API}/${deleting!.key}`);
            showToast.success("Setting deleted successfully");
            list.reload();
          } catch (e) {
            showToast.error(getErrorMessage(e, "Could not delete the setting"));
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
