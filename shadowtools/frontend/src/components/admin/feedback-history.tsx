/* Status history of one feedback message, as a table in its details dialog (newest first). */
"use client";

import { useEffect, useState } from "react";
import { DataTableWithPagination, type TableColumn } from "@/components/shared/common/data-table";
import { FeedbackStatusBadge } from "@/components/admin/feedback-badges";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { fetchFeedbackHistory } from "@/features/feedback/store/thunks/feedback-thunks";
import type { FeedbackHistoryItem } from "@/features/feedback/store/models/response/feedback-response";

const PAGE_SIZE = 5;

const columns: TableColumn<FeedbackHistoryItem>[] = [
  {
    key: "createdAt",
    label: "Date",
    render: (h) => <span className="whitespace-nowrap text-sm text-muted-foreground">{dateTimeFormat(h.createdAt)}</span>,
  },
  {
    key: "change",
    label: "Change",
    render: (h) =>
      h.fromStatus ? (
        <span className="inline-flex flex-wrap items-center gap-1.5 text-sm">
          <FeedbackStatusBadge status={h.fromStatus} />
          <span className="text-muted-foreground" aria-label="to">
            →
          </span>
          <FeedbackStatusBadge status={h.toStatus} />
          {h.fromStatus === h.toStatus && <span className="text-xs text-muted-foreground">(note updated)</span>}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-sm">
          <span className="font-medium">Received</span>
          <span className="text-muted-foreground">as</span>
          <FeedbackStatusBadge status={h.toStatus} />
        </span>
      ),
  },
  { key: "actor", label: "By", render: (h) => <span className="text-sm">{h.actor === "visitor" ? "Visitor" : h.actor}</span> },
  {
    key: "note",
    label: "Note",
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

export function FeedbackHistory({ feedbackId, refreshKey }: { feedbackId: string; refreshKey?: unknown }) {
  const [items, setItems] = useState<FeedbackHistoryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let live = true;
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
      <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status history</h3>
      <DataTableWithPagination
        tableTitle="History"
        data={rows}
        columns={columns}
        viewable={false}
        loading={items === null && !failed}
        emptyMessage={failed ? "Could not load the history" : "No history yet"}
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
