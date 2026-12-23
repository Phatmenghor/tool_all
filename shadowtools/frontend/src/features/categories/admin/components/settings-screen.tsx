/* Settings screen: API search + New, table (# / view / edit / delete). */
"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { SettingModal } from "@/components/admin/setting-modal";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { settingsTableColumns } from "@/components/tables";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useDeleteConfirm } from "@/features/common/hooks/use-delete-confirm";
import { useServerList } from "@/hooks/use-server-list";
import { createSetting, deleteSetting, SETTINGS_LIST_ENDPOINT, updateSetting } from "../services/settings.service";
import type { SiteSetting } from "../store/models/settings";

/** Admin site settings list with create / edit / delete. */
export function SettingsScreen() {
  const { t } = useOptionalI18n();
  const list = useServerList<SiteSetting>({ endpoint: SETTINGS_LIST_ENDPOINT, idKey: "key" });
  const editing = list.ui.action === "edit" ? (list.items.find((x) => x.key === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;

  const del = useDeleteConfirm<SiteSetting>({
    remove: (s) => deleteSetting(s.key),
    onDeleted: list.reload,
    successMessage: t("admin.settings.deleted"),
    failureMessage: t("admin.settings.deleteFailed"),
  });

  const columns = useMemo(() => settingsTableColumns({ t, onEdit: (s) => list.openAction("edit", s.key), onDelete: del.setDeleting }), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("admin.settings.title"), href: "" },
        ]}
        title={t("admin.settings.title")}
        searchValue={list.search}
        searchPlaceholder={t("admin.settings.search")}
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText={t("admin.common.new")}
        buttonTooltip={t("admin.settings.create")}
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
      />

      <DataTableWithPagination
        tableTitle={t("admin.settings.title")}
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage={t("admin.settings.empty")}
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
          if (isCreate) await createSetting(payload);
          else await updateSetting(payload);
          list.reload();
        }}
      />

      <DeleteConfirmationModal
        isOpen={!!del.deleting}
        onClose={() => del.setDeleting(null)}
        title={t("admin.settings.deleteTitle")}
        description={t("admin.settings.deleteDescription")}
        itemName={del.deleting?.key}
        onDelete={del.confirm}
      />
    </div>
  );
}
