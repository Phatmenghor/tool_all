"use client";

import { PageSkeleton } from "@/components/shared/common/page-skeleton";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { skipToken } from "@reduxjs/toolkit/query";
import { useGetCategoryByIdQuery } from "@/redux/features/resource-details-api";
import { ClassificationFormModal } from "@/components/admin/classification-form-modal";
import { ClassificationDetailModal } from "@/components/admin/classification-detail-modal";
import {
  categoriesTableColumns,
  useCategoriesState,
  fetchAllCategoriesService,
  deleteCategoryService,
  CATEGORY_DEFAULT_FILTERS,
  hydrateFilters,
  setPageNo,
  setPageSize,
  setSearchFilter,
} from "@/features/categories";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";
import { useI18n } from "@/context/i18n-provider";
import { canAccessAdmin } from "@/lib/access";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { classificationText } from "@/lib/localized-catalog";

export default function CategoryPage() {
  const { t, locale } = useI18n();
  const { currentUser } = useAuthState();
  const allowed = canAccessAdmin(currentUser);
  const { content, data, isLoading, error, filters, pagination, dispatch } = useCategoriesState();
  const page = useCrudListPage({
    baseRoute: "/admin/categories",
    filters,
    defaults: CATEGORY_DEFAULT_FILTERS,
    hydrateFilters,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo,
    locale,
    fetchList: ({ pageNo, pageSize }, search, sort) =>
      dispatch(fetchAllCategoriesService({ pageNo, pageSize, search, locale, ...sort })),
    remove: (id) => dispatch(deleteCategoryService(id)).unwrap(),
    itemLabel: (row) => classificationText(row, locale),
    entityName: t("categories.entity"),
  });
  const columns = categoriesTableColumns({
    t,
    allowed,
    locale,
    onEdit: page.handlers.openEdit,
    onDelete: page.handlers.openDelete,
  });
  const editing = content.find((row) => row.id === page.modal.id);
  const detail = useGetCategoryByIdQuery(page.detail.id || skipToken, { refetchOnMountOrArgChange: true });

  if (isLoading && !data && !filters.search) return <PageSkeleton />;

  return (
    <div className="flex flex-col gap-4 px-2">
      <CardHeaderSection
        title={t("categories.title")}
        searchPlaceholder={t("common.search")}
        searchValue={filters.search}
        onSearchChange={(event) => dispatch(setSearchFilter(event.target.value))}
        {...page.headerProps}
        buttonText={allowed ? t("common.new") : undefined}
        buttonIcon={<Plus />}
        openModal={allowed ? page.handlers.openCreate : undefined}
      />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <DataTableWithPagination
        columns={columns}
        data={content}
        loading={isLoading}
        onView={page.handlers.openDetail}
        tableTitle={t("categories.title")}
        emptyMessage={t("common.empty")}
        totalElements={pagination.totalElements}
        totalPages={pagination.totalPages}
        currentPage={filters.pageNo}
        pageSize={filters.pageSize}
        onPageSizeChange={(size) => dispatch(setPageSize(size))}
        onPageChange={page.handlePageChange}
        getRowKey={(row) => row.id}
        {...page.sortProps}
      />
      {page.detail.isOpen && (
        <ClassificationDetailModal query={detail} onClose={page.handlers.closeDetail} />
      )}
      {allowed && (page.ui.action === "create" || editing) && (
        <ClassificationFormModal
          row={editing}
          kind="categories"
          entity={t("categories.entity")}
          onClose={page.handlers.closeModal}
          onSaved={() => {
            page.handlers.closeModal();
            page.reload();
          }}
        />
      )}
      {page.del.item && (
        <DeleteConfirmationModal
          isOpen
          onClose={page.handlers.closeDelete}
          onDelete={page.confirmDelete}
          isSubmitting={page.isDeleting}
          title={t("dialogs.delete")}
          description={t("dialogs.deleteRecord")}
          itemName={classificationText(page.del.item, locale)}
        />
      )}
    </div>
  );
}
