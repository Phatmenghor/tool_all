"use client";
/** Account history: the recent results kept on this device by the tool workspace. Nothing here is sent to the server. */
import { Trash2 } from "lucide-react";
import { AppButton, AppLink, AppSimpleTable, EmptyState } from "@/components/custom";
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
        <h1 className="title-page">{t("studio.history")}</h1>
        {history.length > 0 && (
          <AppButton type="button" variant="outline" size="sm" onClick={() => dispatch(workspaceActions.clearHistory(undefined))}>
            {t("studio.clearHistory")}
          </AppButton>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t("studio.historyEmpty")}</p>
      {history.length === 0 ? (
        <EmptyState title={t("admin.feedback.historyEmpty")} />
      ) : (
        <AppSimpleTable
          className="rounded-2xl border border-border bg-card"
          rows={history}
          getRowKey={(h) => h.id}
          ariaLabel={t("studio.history")}
          columns={[
            {
              key: "tool",
              header: t("admin.chart.tool"),
              headerClassName: "sr-only",
              className: "p-3 font-medium",
              render: (h) => <AppLink href={`/${h.slug}`}>{h.name}</AppLink>,
            },
            {
              key: "at",
              header: t("admin.feedback.date"),
              headerClassName: "sr-only",
              className: "p-3 text-muted-foreground",
              render: (h) => dateTimeFormat(new Date(h.at).toISOString()),
            },
            {
              key: "preview",
              header: t("studio.json.preview"),
              headerClassName: "sr-only",
              className: "max-w-[24ch] truncate p-3 text-muted-foreground",
              title: (h) => h.preview,
              render: (h) => h.preview,
            },
            {
              key: "size",
              header: t("fieldLabels.size"),
              headerClassName: "sr-only",
              className: "p-3 text-muted-foreground",
              render: (h) => (h.size ? formatBytes(h.size) : "—"),
            },
            {
              key: "remove",
              header: t("table.actions"),
              headerClassName: "sr-only",
              className: "p-3 text-right",
              render: (h) => (
                <ActionButton
                  icon={<Trash2 className="h-4 w-4" />}
                  tooltip={t("screens.media.remove")}
                  onClick={() => dispatch(workspaceActions.removeHistory(h.id))}
                />
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
