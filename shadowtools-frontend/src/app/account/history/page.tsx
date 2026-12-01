"use client";
import { RowDetail } from "@/components/shared/common/row-detail";

import { useEffect, useState } from "react";
import { AppSkeleton, EmptyState } from "@/components/custom";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectAccount } from "@/redux/features/account/store/selectors/account-selectors";
import { fetchHistoryService } from "@/redux/features/account/store/thunks/account-thunks";
import { getStatusColor } from "@/utils/styles/enum-style";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { formatBytes } from "@/components/tools/file-dropzone";

export default function HistoryPage() {
  const dispatch = useAppDispatch();
  const { history, isHistoryLoading } = useAppSelector(selectAccount);
  const [page, setPage] = useState(1);
  useEffect(() => { dispatch(fetchHistoryService({ pageNo: page, pageSize: 15 })); }, [dispatch, page]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Processing history</h1>
      <p className="text-sm text-muted-foreground">Only details are kept here. The result files themselves are deleted shortly after processing.</p>
      {isHistoryLoading && !history ? <AppSkeleton className="h-48 w-full" /> : history && history.content.length > 0 ? (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead><tr className="text-left"><th>Tool</th><th>When</th><th>Result</th><th>Time</th><th>Status</th><th>Details</th></tr></thead>
              <tbody>
                {history.content.map((j) => (
                  <tr key={j.id}>
                    <td className="font-medium">{j.tool}</td>
                    <td>{dateTimeFormat(j.createdAt)}</td>
                    <td>{j.sizeBytes ? formatBytes(j.sizeBytes) : "—"}</td>
                    <td>{j.durationMs ? `${(j.durationMs / 1000).toFixed(1)} s` : "—"}</td>
                    <td><span className={getStatusColor(j.status === "FAILED" ? "FAILED" : "ACTIVE")} title={j.errorMessage ?? undefined}>{j.status}</span></td>
                    <td><RowDetail data={j} title={j.tool} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-center"><CustomPagination currentPage={history.pageNo} totalPages={history.totalPages} onPageChange={setPage} /></div>
        </>
      ) : <EmptyState title="No processing history yet." />}
    </div>
  );
}
