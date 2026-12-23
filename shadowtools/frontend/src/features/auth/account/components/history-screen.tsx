"use client";
/** Account history: the recent results kept on this device by the tool workspace. Nothing here is sent to the server. */
import { Trash2 } from "lucide-react";
import { EmptyState, AppLink } from "@/components/custom";
import { ActionButton } from "@/components/button/action-button";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useAppDispatch } from "@/redux/store";
import { useWorkspaceStorage } from "@/workspace/state/hooks";
import { workspaceActions } from "@/workspace/state/workspace-slice";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { formatBytes } from "@/components/tools/file-dropzone";

/** The history screen (rendered by its route). */
export function HistoryScreen() {
  const dispatch = useAppDispatch();
  const { t } = useOptionalI18n();
  const { history } = useWorkspaceStorage();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("studio.history")}</h1>
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => dispatch(workspaceActions.clearHistory(undefined))}
            className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted"
          >
            {t("studio.clearHistory")}
          </button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t("studio.historyEmpty")}</p>
      {history.length === 0 ? (
        <EmptyState title={t("studio.history")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-b last:border-0">
                  <td className="p-3 font-medium">
                    <AppLink href={`/${h.slug}`}>{h.name}</AppLink>
                  </td>
                  <td className="p-3 text-muted-foreground">{dateTimeFormat(new Date(h.at).toISOString())}</td>
                  <td className="max-w-[24ch] truncate p-3 text-muted-foreground" title={h.preview}>
                    {h.preview}
                  </td>
                  <td className="p-3 text-muted-foreground">{h.size ? formatBytes(h.size) : "—"}</td>
                  <td className="p-3 text-right">
                    <ActionButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip={t("studio.clearHistory")}
                      onClick={() => dispatch(workspaceActions.removeHistory(h.id))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
