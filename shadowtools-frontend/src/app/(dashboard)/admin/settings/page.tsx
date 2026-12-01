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
import type { SiteSetting } from "@/redux/features/admin/store/thunks/admin-thunks";

const API = "/api/v1/admin/settings";

export default function AdminSettingsPage() {
  const list = useServerList<SiteSetting>({ endpoint: `${API}/all` });
  const [modal, setModal] = useState<{ open: boolean; setting: SiteSetting | null }>({ open: false, setting: null });
  const [deleting, setDeleting] = useState<SiteSetting | null>(null);

  const columns = useMemo(() => settingsTableColumns({ onEdit: (s) => setModal({ open: true, setting: s }), onDelete: setDeleting }), []);

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Settings", href: "" }]}
        title="Settings"
        searchValue={list.search}
        searchPlaceholder="Search settings..."
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText="New"
        buttonTooltip="Create a setting"
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => setModal({ open: true, setting: null })}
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
        onPageChange={list.setPage}
      />
      <SettingModal
        open={modal.open}
        setting={modal.setting}
        onClose={() => setModal({ open: false, setting: null })}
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
