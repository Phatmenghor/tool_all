/* Categories: API search + status filter + New, table (# / view / edit / delete). */
"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { CategoryModal } from "@/components/admin/category-modal";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { categoriesTableColumns } from "@/components/tables";
import { CATEGORY_STATUS_FILTER } from "@/constants/filters";
import { ROUTES } from "@/constants/app-routes/routes";
import { useServerList } from "@/hooks/use-server-list";
import { getErrorMessage } from "@/lib/errors";
import { axiosClientWithAuth } from "@/utils/axios";
import type { CategorySummary } from "@/types/catalog";

const API = "/api/v1/admin/categories";

export default function AdminCategoriesPage() {
  const list = useServerList<CategorySummary, { status: string }>({ endpoint: `${API}/all`, filters: { status: "ALL" } });
  const [modal, setModal] = useState<{ open: boolean; category: CategorySummary | null }>({ open: false, category: null });
  const [deleting, setDeleting] = useState<CategorySummary | null>(null);

  const columns = useMemo(() => categoriesTableColumns({ onEdit: (c) => setModal({ open: true, category: c }), onDelete: setDeleting }), []);

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Categories", href: "" }]}
        title="Categories"
        searchValue={list.search}
        searchPlaceholder="Search categories..."
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText="New"
        buttonTooltip="Create a category"
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => setModal({ open: true, category: null })}
        customSelect={<CustomSelect label="Status" options={CATEGORY_STATUS_FILTER} value={list.filters.status} onValueChange={(v) => list.setFilter("status", v)} />}
      />
      <DataTableWithPagination
        tableTitle="Categories"
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage="No categories found"
        getRowKey={(c) => c.id}
        currentPage={list.page}
        totalPages={list.totalPages}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        detailHide={["code", "icon"]}
      />
      <CategoryModal
        open={modal.open}
        category={modal.category}
        onClose={() => setModal({ open: false, category: null })}
        onSave={async (id, payload) => {
          if (id) await axiosClientWithAuth.put(`${API}/${id}`, payload);
          else await axiosClientWithAuth.post(API, payload);
          list.reload();
        }}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete category"
        description="The category is removed from the site. A category that still has tools cannot be deleted."
        itemName={deleting?.name}
        onDelete={async () => {
          try {
            await axiosClientWithAuth.delete(`${API}/${deleting!.id}`);
            showToast.success("Category deleted successfully");
            list.reload();
          } catch (e) {
            showToast.error(getErrorMessage(e, "Could not delete the category"));
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
