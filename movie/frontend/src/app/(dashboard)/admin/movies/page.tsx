"use client";

import { canAccessAdmin } from "@/lib/access";
import { PageSkeleton } from "@/components/shared/common/page-skeleton";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { ALL } from "@/constants/filters";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { useI18n } from "@/context/i18n-provider";
import { classificationFields, classificationKeys, type ClassificationOptions } from "@/features/shared/classification";
import { classificationText } from "@/lib/localized-catalog";
import { getErrorMessage } from "@/lib/errors";
import { loadAllClassifications } from "@/components/admin/classification-helpers";
import { MovieFormModal } from "@/components/admin/movie-form-modal";
import { MovieDetailModal } from "@/components/admin/movie-detail-modal";
import {
  moviesTableColumns,
  useMoviesState,
  fetchAllMoviesService,
  deleteMovieService,
  MOVIE_DEFAULT_FILTERS,
  hydrateFilters,
  setPageNo,
  setPageSize,
  setSearchFilter,
  setFilters,
} from "@/features/movies";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";

export default function MoviePage() {
  const { t, locale, formatNumber } = useI18n();
  const { currentUser } = useAuthState();
  const allowed = canAccessAdmin(currentUser);
  const { content, data, isLoading, error, filters, pagination, dispatch } = useMoviesState();
  const page = useCrudListPage({
    baseRoute: "/admin/movies",
    filters,
    defaults: MOVIE_DEFAULT_FILTERS,
    hydrateFilters,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo,
    locale,
    fetchList: ({ pageNo, pageSize, categoryId, movieTypeId, groupId }, search, sort) =>
      dispatch(fetchAllMoviesService({ pageNo, pageSize, categoryId, movieTypeId, groupId, search, locale, ...sort })),
    remove: (id) => dispatch(deleteMovieService(id)).unwrap(),
    itemLabel: (row) => row.title,
    entityName: t("movies.entity"),
  });
  const columns = moviesTableColumns({
    t,
    allowed,
    locale,
    formatNumber,
    onEdit: page.handlers.openEdit,
    onDelete: page.handlers.openDelete,
  });
  const editing = content.find((row) => row.id === page.modal.id);
  const [classifications, setClassifications] = useState<ClassificationOptions>({
    category: [], movieType: [], group: [],
  });
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      loadAllClassifications("categories", locale, controller.signal),
      loadAllClassifications("movie-types", locale, controller.signal),
      loadAllClassifications("groups", locale, controller.signal),
    ])
      .then(([category, movieType, group]) => {
        if (!controller.signal.aborted)
          setClassifications({ category, movieType, group });
      })
      .catch((problem) => {
        if (!controller.signal.aborted)
          showToast.error(getErrorMessage(problem));
      });
    return () => controller.abort();
  }, [locale]);

  if (isLoading && !data && !filters.search) return <PageSkeleton />;

  return (
    <div className="flex flex-col gap-4 px-2">
      <CardHeaderSection
        title={t("movies.title")}
        searchPlaceholder={t("common.search")}
        searchValue={filters.search}
        onSearchChange={(event) => dispatch(setSearchFilter(event.target.value))}
        {...page.headerProps}
        customSelect={
          <>
            {classificationKeys.map((key) => {
              const { adminFilter, labels } = classificationFields[key];
              return (
                <CustomSelect
                  key={key}
                  label=""
                  placeholder={t(labels + ".entity")}
                  value={filters[adminFilter]}
                  onValueChange={(value) => dispatch(setFilters({ [adminFilter]: value }))}
                  options={[
                    { value: ALL, label: t(labels + ".all") },
                    ...classifications[key].map((item) => ({
                      value: String(item.id),
                      label: classificationText(item, locale),
                    })),
                  ]}
                />
              );
            })}
          </>
        }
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
        tableTitle={t("movies.title")}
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
        <MovieDetailModal id={page.detail.id} onClose={page.handlers.closeDetail} />
      )}
      {allowed && (page.ui.action === "create" || editing) && (
        <MovieFormModal
          row={editing}
          classifications={classifications}
          entity={t("movies.entity")}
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
          itemName={page.del.item.title}
        />
      )}
    </div>
  );
}
