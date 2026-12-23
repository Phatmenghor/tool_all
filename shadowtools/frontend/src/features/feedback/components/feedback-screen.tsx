/* Tool feedback inbox, same pattern as the tool catalog: filters, data table (eye = details, edit = review), shared modals. */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MailWarning, Star } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { FeedbackReviewModal } from "@/components/admin/feedback-review-modal";
import { FeedbackHistory } from "@/components/admin/feedback-history";
import { StarRating } from "@/components/admin/feedback-badges";
import type { DetailFields } from "@/components/shared/common/row-detail";
import { feedbackTableColumns } from "@/components/tables";
import { ROUTES } from "@/constants/app-routes/routes";
import { getFeedbackRatingFilter, getFeedbackReadFilter } from "@/constants/filters";
import { useServerList } from "@/hooks/use-server-list";
import { getErrorMessage } from "@/lib/errors";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { FEEDBACK_STATUSES, FeedbackResponseModel } from "@/features/feedback/store/models/response/feedback-response";
import {
  deleteFeedbackService,
  fetchFeedbackStatsService,
  fetchFeedbackByIdService,
  updateFeedbackService,
} from "@/features/feedback/store/thunks/feedback-thunks";

type Filters = { status: string; read: string; rating: string };
/** Details: stars for the rating; the latest note (every note is kept in the history table) shows last as "Note". */
const DETAIL_FIELDS: DetailFields = {
  render: { rating: (v) => <StarRating value={typeof v === "number" ? v : null} /> },
  labels: { adminNote: "Note" },
  last: ["adminNote"],
};
const DEFAULTS: Filters = { status: "ALL", read: "ALL", rating: "ALL" };

/** The feedback screen (rendered by its route). */
export function FeedbackScreen() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const stats = useAppSelector((s) => s.feedback.stats);
  const list = useServerList<FeedbackResponseModel, Filters>({ endpoint: "/api/v1/admin/feedback/all", filters: DEFAULTS });
  const [deleting, setDeleting] = useState<FeedbackResponseModel | null>(null);
  const viewId = list.ui.action === "view" ? (list.ui.id ?? null) : null;
  const reviewing = list.ui.action === "edit" ? (list.items.find((x) => x.id === list.ui.id) ?? null) : null;

  const refreshStats = useCallback(() => dispatch(fetchFeedbackStatsService()), [dispatch]);
  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  const afterChange = () => {
    list.reload();
    refreshStats();
  };

  // Viewing details calls the detail API, which marks an unread message read.
  useEffect(() => {
    if (!viewId) return;
    const f = list.items.find((x) => x.id === viewId);
    if (!f || f.isRead) return;
    dispatch(fetchFeedbackByIdService(viewId))
      .unwrap()
      .then(afterChange)
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewId]);

  const columns = useMemo(
    () => feedbackTableColumns({ t, onReview: (f) => list.openAction("edit", f.id), onDelete: setDeleting }),
    [t], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const statusOptions = ["ALL", ...FEEDBACK_STATUSES].map((s) => ({
    value: s,
    label: s === "ALL" ? t("admin.feedback.allStatus") : t(`admin.feedback.status.${s}`),
  }));

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("admin.feedback.breadcrumb"), href: "" },
        ]}
        title={t("admin.feedback.title")}
        searchValue={list.search}
        searchPlaceholder={t("admin.feedback.search")}
        onSearchChange={(e) => list.setSearch(e.target.value)}
        {...list.headerProps}
        customSelect={
          <>
            <CustomSelect
              label={t("admin.common.status")}
              options={statusOptions}
              value={list.filters.status}
              onValueChange={(v) => list.setFilter("status", v)}
            />
            <CustomSelect
              label={t("admin.feedback.read")}
              options={getFeedbackReadFilter(t)}
              value={list.filters.read}
              onValueChange={(v) => list.setFilter("read", v)}
            />
            <CustomSelect
              label={t("admin.feedback.rating")}
              options={getFeedbackRatingFilter(t)}
              value={list.filters.rating}
              onValueChange={(v) => list.setFilter("rating", v)}
            />
          </>
        }
      />
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-sm text-muted-foreground" data-testid="feedback-summary">
        <span className="inline-flex items-center gap-1.5">
          <MailWarning className="h-4 w-4" aria-hidden="true" />
          {t("admin.feedback.unread", { count: stats?.unread ?? 0 })}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
          {stats?.avgRating != null
            ? t("admin.feedback.average", { avg: stats.avgRating.toFixed(1), count: stats.ratingCount })
            : t("admin.feedback.noRatings")}
        </span>
      </p>
      <DataTableWithPagination
        tableTitle={t("admin.feedback.tableTitle")}
        detailHide={["id", "userId", "toolSlug"]}
        detailAudit={["createdAt", "updatedAt", "updatedBy"]}
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage={t("admin.feedback.empty")}
        getRowKey={(f) => f.id}
        currentPage={list.page}
        totalPages={list.totalPages}
        pageSize={list.pageSize}
        onPageSizeChange={list.setPageSize}
        onPageChange={list.setPage}
        viewKey={viewId}
        onViewKeyChange={(k) => (k ? list.openAction("view", k) : list.closeAction())}
        onEditRow={(f) => list.openAction("edit", f.id)}
        detailFields={{ ...DETAIL_FIELDS, labels: { adminNote: t("admin.feedback.note") } }}
        detailExtra={(f) => <FeedbackHistory feedbackId={f.id} refreshKey={f.updatedAt} />}
        {...list.sortProps}
      />
      <FeedbackReviewModal
        feedback={reviewing}
        onClose={list.closeAction}
        onSave={async (status, adminNote) => {
          try {
            await dispatch(updateFeedbackService({ id: reviewing!.id, status, adminNote })).unwrap();
          } catch (e) {
            throw getErrorMessage(e, t("admin.feedback.reviewFailed"));
          }
          showToast.success(t("admin.feedback.markedAs", { status: t(`admin.feedback.status.${status}`).toLowerCase() }));
          afterChange();
        }}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title={t("admin.feedback.deleteTitle")}
        description={t("admin.feedback.deleteDescription")}
        itemName={deleting ? `${deleting.toolName}: ${deleting.message.slice(0, 60)}` : undefined}
        onDelete={async () => {
          try {
            await dispatch(deleteFeedbackService(deleting!.id)).unwrap();
            showToast.success(t("admin.feedback.deleted"));
            afterChange();
          } catch (e) {
            showToast.error(getErrorMessage(e, t("admin.feedback.deleteFailed")));
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
