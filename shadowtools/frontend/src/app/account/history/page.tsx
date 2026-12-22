"use client";
/** Page for the account/history route. */
import { RecordDetailModal } from "@/components/shared/common/row-detail";
import { Eye } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppSkeleton, EmptyState } from "@/components/custom";
import { ActionButton } from "@/components/button/action-button";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useEncryptedRouteState } from "@/hooks/use-encrypted-route-state";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectAccount } from "@/features/auth/account/store/selectors/account-selectors";
import { fetchHistoryService } from "@/features/auth/account/store/thunks/account-thunks";
import { getStatusColor } from "@/utils/styles/enum-style";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { formatBytes } from "@/components/tools/file-dropzone";

const SIZES = [5, 10, 15, 25, 50, 100];
type HistoryRoute = { pageNo: number; pageSize: number; uiAction: string; uiActionId: string };

export default function HistoryPage() {
  const dispatch = useAppDispatch();
  const { t } = useOptionalI18n();
  const { history, isHistoryLoading } = useAppSelector(selectAccount);
  // page, page size and the open details dialog live in the encrypted ?q= token
  const defaults = useMemo<HistoryRoute>(() => ({ pageNo: 1, pageSize: 15, uiAction: "", uiActionId: "" }), []);
  const { initial, write } = useEncryptedRouteState(defaults, (st) => { setPage(st.pageNo); setPageSize(st.pageSize); setView(st.uiAction === "view" ? st.uiActionId : ""); });
  const start = initial ?? defaults;
  const [page, setPage] = useState(start.pageNo);
  const [pageSize, setPageSize] = useState(start.pageSize);
  const [view, setView] = useState(start.uiAction === "view" ? start.uiActionId : "");

  useEffect(() => { dispatch(fetchHistoryService({ pageNo: page, pageSize })); }, [dispatch, page, pageSize]);
  useEffect(() => { write({ pageNo: page, pageSize, uiAction: view ? "view" : "", uiActionId: view }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [page, pageSize, view]);
  // a ?q= view of a job that is not on this page is dropped
  useEffect(() => { if (view && !isHistoryLoading && history && !history.content.some((j) => j.id === view)) setView(""); }, [view, history, isHistoryLoading]);

  const viewing = view ? history?.content.find((j) => j.id === view) ?? null : null;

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
                    <td><ActionButton icon={<Eye className="h-4 w-4" />} tooltip="View details" onClick={() => setView(j.id)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            {history.totalElements >= 5 ? (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>{t("table.rowsPerPage")}</span>
                <select data-testid="page-size-select" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground">
                  {SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            ) : <span />}
            <CustomPagination currentPage={history.pageNo} totalPages={history.totalPages} onPageChange={setPage} />
          </div>
          {viewing && <RecordDetailModal data={viewing} title={viewing.tool} onClose={() => setView("")} />}
        </>
      ) : <EmptyState title="No processing history yet." />}
    </div>
  );
}
