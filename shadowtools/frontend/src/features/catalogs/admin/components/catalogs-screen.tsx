/* Catalogs screen: API search + status filter + New, table (# / view / edit / delete). */
"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { CatalogModal } from "@/components/admin/catalog-modal";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { catalogsTableColumns } from "@/components/tables";
import { getCatalogStatusFilter } from "@/constants/filters";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useDeleteConfirm } from "@/features/common/hooks/use-delete-confirm";
import { useServerList } from "@/hooks/use-server-list";
import type { CatalogSummary } from "@/features/catalogs";
import { CATALOGS_LIST_ENDPOINT, createCatalog, deleteCatalog, updateCatalog } from "../services/catalogs-admin.service";

/** Admin catalogs list with status filter and create / edit / delete. */
export function CatalogsScreen() {
  const { t } = useOptionalI18n();
  const list = useServerList<CatalogSummary, { status: string }>({ endpoint: CATALOGS_LIST_ENDPOINT, filters: { status: "ALL" } });
  const editing = list.ui.action === "edit" ? (list.items.find((c) => c.id === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;

  const del = useDeleteConfirm<CatalogSummary>({
    remove: (c) => deleteCatalog(c.id),
    onDeleted: list.reload,
    successMessage: t("admin.catalogs.deleted"),
    failureMessage: t("admin.catalogs.deleteFailed"),
  });

  const columns = useMemo(() => catalogsTableColumns({ t, onEdit: (c) => list.openAction("edit", c.id), onDelete: del.setDeleting }), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("admin.catalogs.title"), href: "" },
        ]}
        title={t("admin.catalogs.title")}
        searchValue={list.search}
        searchPlaceholder={t("admin.catalogs.search")}
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText={t("admin.common.new")}
        buttonTooltip={t("admin.catalogs.create")}
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
        customSelect={
          <CustomSelect
            label={t("admin.common.status")}
            options={getCatalogStatusFilter(t)}
            value={list.filters.status}
            onValueChange={(v) => list.setFilter("status", v)}
          />
        }
      />

      <DataTableWithPagination
        tableTitle={t("admin.catalogs.title")}
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage={t("admin.catalogs.empty")}
        getRowKey={(c) => c.id}
        currentPage={list.page}
        totalPages={list.totalPages}
        pageSize={list.pageSize}
        onPageSizeChange={list.setPageSize}
        onPageChange={list.setPage}
        detailHide={["code", "icon"]}
        viewKey={list.ui.action === "view" ? (list.ui.id ?? null) : null}
        onViewKeyChange={(k) => (k ? list.openAction("view", k) : list.closeAction())}
        onEditRow={(r) => list.openAction("edit", r.id)}
        {...list.sortProps}
      />

      <CatalogModal
        open={modalOpen}
        catalog={editing}
        onClose={list.closeAction}
        onSave={async (id, payload) => {
          if (id) await updateCatalog(id, payload);
          else await createCatalog(payload);
          list.reload();
        }}
      />

      <DeleteConfirmationModal
        isOpen={!!del.deleting}
        onClose={() => del.setDeleting(null)}
        title={t("admin.catalogs.deleteTitle")}
        description={t("admin.catalogs.deleteDescription")}
        itemName={del.deleting?.name}
        onDelete={del.confirm}
      />
    </div>
  );
}
