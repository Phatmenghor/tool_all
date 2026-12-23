/* Catalogs: API search + status filter + New, table (# / view / edit / delete). */
"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { CatalogModal } from "@/components/admin/catalog-modal";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { catalogsTableColumns } from "@/components/tables";
import { CATALOG_STATUS_FILTER } from "@/constants/filters";
import { ROUTES } from "@/constants/app-routes/routes";
import { useServerList } from "@/hooks/use-server-list";
import { getErrorMessage } from "@/lib/errors";
import { axiosClientWithAuth } from "@/utils/axios";
import type { CatalogSummary } from "@/features/catalogs";

const API = "/api/v1/admin/catalogs";

export default function AdminCatalogsPage() {
  const list = useServerList<CatalogSummary, { status: string }>({ endpoint: `${API}/all`, filters: { status: "ALL" } });
  const editing = list.ui.action === "edit" ? (list.items.find((c) => c.id === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;
  const [deleting, setDeleting] = useState<CatalogSummary | null>(null);

  const columns = useMemo(() => catalogsTableColumns({ onEdit: (c) => list.openAction("edit", c.id), onDelete: setDeleting }), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: "Dashboard", href: ROUTES.DASHBOARD.INDEX },
          { label: "Catalogs", href: "" },
        ]}
        title="Catalogs"
        searchValue={list.search}
        searchPlaceholder="Search catalogs..."
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText="New"
        buttonTooltip="Create a catalog"
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
        customSelect={
          <>
            <CustomSelect
              label="Status"
              options={CATALOG_STATUS_FILTER}
              value={list.filters.status}
              onValueChange={(v) => list.setFilter("status", v)}
            />
          </>
        }
      />
      <DataTableWithPagination
        tableTitle="Catalogs"
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage="No catalogs found"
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
          if (id) await axiosClientWithAuth.put(`${API}/${id}`, payload);
          else await axiosClientWithAuth.post(API, payload);
          list.reload();
        }}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete catalog"
        description="The catalog is removed from the site. A catalog that still has tools cannot be deleted."
        itemName={deleting?.name}
        onDelete={async () => {
          try {
            await axiosClientWithAuth.delete(`${API}/${deleting!.id}`);
            showToast.success("Catalog deleted successfully");
            list.reload();
          } catch (e) {
            showToast.error(getErrorMessage(e, "Could not delete the catalog"));
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
