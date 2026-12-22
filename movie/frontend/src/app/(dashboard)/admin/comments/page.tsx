"use client";

import { canAccessAdmin } from "@/lib/access";
import { PageSkeleton } from "@/components/shared/common/page-skeleton";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { useI18n } from "@/context/i18n-provider";
import { CommentDetailModal } from "@/components/admin/comment-detail-modal";
import {
  commentsTableColumns,
  useCommentsState,
  fetchAllCommentsService,
  deleteCommentService,
  COMMENT_DEFAULT_FILTERS,
  hydrateFilters,
  setPageNo,
  setPageSize,
  setSearchFilter,
} from "@/features/comments";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";

export default function CommentPage() {
  const { t, locale, formatDate } = useI18n();
  const { currentUser } = useAuthState();
  const allowed = canAccessAdmin(currentUser);
  const { content, data, isLoading, error, filters, pagination, dispatch } = useCommentsState();
  const page = useCrudListPage({
    baseRoute: "/admin/comments",
    filters,
    defaults: COMMENT_DEFAULT_FILTERS,
    hydrateFilters,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo,
    locale,
    fetchList: ({ pageNo, pageSize }, search, sort) =>
      dispatch(fetchAllCommentsService({ pageNo, pageSize, search, locale, ...sort })),
    remove: (id) => dispatch(deleteCommentService(id)).unwrap(),
    itemLabel: (row) => row.content,
    entityName: t("comments.title"),
  });
  const columns = commentsTableColumns({
    t,
    allowed,
    formatDate,
    onDelete: page.handlers.openDelete,
  });

  if (isLoading && !data && !filters.search) return <PageSkeleton />;

  return (
    <div className="flex flex-col gap-4 px-2">
      <CardHeaderSection
        title={t("comments.title")}
        searchPlaceholder={t("common.search")}
        searchValue={filters.search}
        onSearchChange={(event) => dispatch(setSearchFilter(event.target.value))}
        {...page.headerProps}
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
        tableTitle={t("comments.title")}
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
        <CommentDetailModal id={page.detail.id} onClose={page.handlers.closeDetail} />
      )}
      {page.del.item && (
        <DeleteConfirmationModal
          isOpen
          onClose={page.handlers.closeDelete}
          onDelete={page.confirmDelete}
          isSubmitting={page.isDeleting}
          title={t("dialogs.delete")}
          description={t("dialogs.deleteRecord")}
          itemName={page.del.item.content}
        />
      )}
    </div>
  );
}
