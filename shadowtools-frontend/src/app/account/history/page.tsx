"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectAccount } from "@/redux/features/account/store/selectors/account-selectors";
import { fetchHistoryService } from "@/redux/features/account/store/thunks/account-thunks";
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
      {isHistoryLoading && !history ? <Skeleton className="h-48 w-full" /> : history && history.content.length > 0 ? (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead><tr className="text-left"><th>Tool</th><th>When</th><th>Result</th><th>Time</th><th>Status</th></tr></thead>
              <tbody>
                {history.content.map((j) => (
                  <tr key={j.id}>
                    <td className="font-medium">{j.tool}</td>
                    <td>{dateTimeFormat(j.createdAt)}</td>
                    <td>{j.sizeBytes ? formatBytes(j.sizeBytes) : "—"}</td>
                    <td>{j.durationMs ? `${(j.durationMs / 1000).toFixed(1)} s` : "—"}</td>
                    <td><Badge variant={j.status === "FAILED" ? "destructive" : "secondary"} title={j.errorMessage ?? undefined}>{j.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-center"><CustomPagination currentPage={history.pageNo} totalPages={history.totalPages} onPageChange={setPage} /></div>
        </>
      ) : <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No processing history yet.</p>}
    </div>
  );
}
