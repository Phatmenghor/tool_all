"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { ToolModal } from "@/components/admin/tool-modal";
import { toolsTableColumns } from "@/components/tables";
import { TOOL_STATUS_FILTER } from "@/constants/filters";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { ROUTES } from "@/constants/app-routes/routes";
import { useDebounce } from "@/utils/debounce/debounce";
import { usePagination } from "@/redux/store/use-pagination";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { useAdminToolsState } from "@/redux/features/tooladmin/store/selectors/tooladmin-selectors";
import { toolsActions } from "@/redux/features/tooladmin/store/slice/tooladmin-slices";
import { createAdminToolService, deleteAdminToolService, fetchAdminToolsService, updateAdminToolService } from "@/redux/features/tooladmin/store/thunks/tooladmin-thunks";
import { fetchAdminCategoriesService } from "@/redux/features/admin/store/thunks/admin-thunks";
import { ToolSummary } from "@/types/catalog";


export default function AdminToolsPage() {
  const dispatch = useAppDispatch();
  const { data, content, isLoading, filters, pagination } = useAdminToolsState();
  const categories = useAppSelector((s) => s.admin.categories);
  const debounced = useDebounce(filters.search, 400);
  const { handlePageChange } = usePagination({ baseRoute: ROUTES.DASHBOARD.TOOLS, defaultPageSize: 15 });
  const [modal, setModal] = useState<{ open: boolean; tool: ToolSummary | null }>({ open: false, tool: null });
  const [deleting, setDeleting] = useState<ToolSummary | null>(null);

  useEffect(() => { dispatch(fetchAdminCategoriesService()); }, [dispatch]);
  const reload = () => dispatch(fetchAdminToolsService({
    search: debounced, pageNo: filters.pageNo, pageSize: 15,
    categorySlug: filters.categorySlug === "ALL" ? undefined : filters.categorySlug,
    status: filters.status === "ALL" ? undefined : filters.status,
  }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [dispatch, debounced, filters.pageNo, filters.categorySlug, filters.status]);

  const columns = useMemo(() => toolsTableColumns({ onEdit: (t) => setModal({ open: true, tool: t }), onDelete: setDeleting }), []);

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Tool catalog", href: "" }]}
        title="Tool catalog"
        buttonText="New"
        buttonTooltip="Create a tool"
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => setModal({ open: true, tool: null })}
        searchValue={filters.search}
        searchPlaceholder="Search tools..."
        onSearchChange={(e) => dispatch(toolsActions.setSearchFilter(e.target.value))}
        customSelect={
          <div className="flex gap-2">
            <CustomSelect label="Category" value={filters.categorySlug} onValueChange={(v) => dispatch(toolsActions.setFilters({ categorySlug: v }))}
              options={[{ value: "ALL", label: "All categories" }, ...categories.map((c) => ({ value: c.slug, label: c.name }))]} />
            <CustomSelect label="Status" value={filters.status} onValueChange={(v) => dispatch(toolsActions.setFilters({ status: v }))}
              options={TOOL_STATUS_FILTER} />
          </div>
        }
      />
      <DataTableWithPagination tableTitle="Tools" detailHide={["code", "usable", "tier", "premium", "categorySlug", "categoryIcon"]} totalElements={data?.totalElements} data={content} columns={columns} loading={isLoading} emptyMessage="No tools found" getRowKey={(t) => t.id}
        currentPage={filters.pageNo} totalPages={pagination.totalPages} onPageChange={(p) => { dispatch(toolsActions.setPageNo(p)); handlePageChange(p); }} />
      <ToolModal
        open={modal.open}
        tool={modal.tool}
        categories={categories}
        onClose={() => setModal({ open: false, tool: null })}
        onSave={async (id, payload) => {
          if (id) await dispatch(updateAdminToolService({ id, update: payload })).unwrap();
          else await dispatch(createAdminToolService(payload)).unwrap();
          reload();
        }}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete tool"
        description="The tool is removed from the site and its pages stop working."
        itemName={deleting?.name}
        onDelete={async () => {
          try {
            await dispatch(deleteAdminToolService(deleting!.id)).unwrap();
            showToast.success("Tool deleted successfully");
            reload();
          } catch (e) {
            showToast.error((e as string) || "Could not delete the tool");
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
