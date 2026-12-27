/* Status history of one feedback message, as a table in its details dialog (newest first). */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { DataTableWithPagination, type TableColumn } from "@/components/shared/common/data-table";
import { FeedbackStatusBadge } from "@/components/admin/feedback-badges";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { fetchFeedbackHistory } from "@/features/feedback/store/thunks/feedback-thunks";
import type { FeedbackHistoryItem } from "@/features/feedback/store/models/response/feedback-response";

const PAGE_SIZE = 5;

/** Table columns of the history list (labels come from the translator). */
const historyColumns = (t: (key: string) => string): TableColumn<FeedbackHistoryItem>[] => [
  {
    key: "createdAt",
    label: t("admin.feedback.date"),
    render: (h) => <span className="whitespace-nowrap text-sm text-muted-foreground">{dateTimeFormat(h.createdAt)}</span>,
  },
  {
    key: "change",
    label: t("admin.feedback.change"),
    render: (h) =>
      h.fromStatus ? (
        <span className="inline-flex flex-wrap items-center gap-1.5 text-sm">
          <FeedbackStatusBadge status={h.fromStatus} />
          <span className="text-muted-foreground" aria-label={t("admin.feedback.to")}>
            →
          </span>
          <FeedbackStatusBadge status={h.toStatus} />
          {h.fromStatus === h.toStatus && <span className="text-xs text-muted-foreground">{t("admin.feedback.noteUpdated")}</span>}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-sm">
          <span className="font-medium">{t("admin.feedback.received")}</span>
          <span className="text-muted-foreground">{t("admin.feedback.receivedAs")}</span>
          <FeedbackStatusBadge status={h.toStatus} />
        </span>
      ),
  },
  {
    key: "actor",
    label: t("admin.feedback.by"),
    render: (h) => <span className="text-sm">{h.actor === "visitor" ? t("admin.feedback.visitor") : h.actor}</span>,
  },
  {
    key: "note",
    label: t("admin.feedback.note"),
    truncate: true,
    maxWidth: "280px",
    render: (h) =>
      h.note ? (
        <span className="text-sm" title={h.note}>
          {h.note}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

/** Paged status history of one feedback message. */
export function FeedbackHistory({ feedbackId, refreshKey }: { feedbackId: string; refreshKey?: unknown }) {
  const { t } = useOptionalI18n();
  const columns = useMemo(() => historyColumns(t), [t]);
  const [items, setItems] = useState<FeedbackHistoryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setFailed(false);
    setPage(1);
    fetchFeedbackHistory(feedbackId)
      .then((h) => live && setItems(h))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [feedbackId, refreshKey]);

  const all = items ?? [];
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <section data-testid="feedback-history" className="space-y-2">
      <h3
        title={t("admin.feedback.historyTitle")}
        className="truncate px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
      >
        {t("admin.feedback.historyTitle")}
      </h3>
      <DataTableWithPagination
        tableTitle={t("admin.feedback.historyShort")}
        data={rows}
        columns={columns}
        viewable={false}
        loading={items === null && !failed}
        emptyMessage={failed ? t("admin.feedback.historyFailed") : t("admin.feedback.historyEmpty")}
        getRowKey={(h, i) => h.id ?? `received-${i}`}
        totalElements={all.length}
        pageSize={PAGE_SIZE}
        currentPage={page}
        totalPages={totalPages}
        onPageChange={setPage}
        paginationSize="sm"
        showPagination={all.length > PAGE_SIZE}
      />
    </section>
  );
}
