/* Timeline of every manual, automated and system change of one tool. */
"use client";

import { useEffect, useState } from "react";
import { AppSkeleton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { TestStatusBadge } from "./testing-badges";
import { fetchTestingHistory } from "./testing.service";
import type { HistoryEntry } from "./testing.model";

export function TestingHistory({ toolId }: { toolId: string }) {
  const { t } = useOptionalI18n();
  const [result, setResult] = useState<{ id: string; entries?: HistoryEntry[]; error?: string } | null>(null);

  useEffect(() => {
    let live = true;
    fetchTestingHistory(toolId).then(
      (entries) => live && setResult({ id: toolId, entries }),
      (e) => live && setResult({ id: toolId, error: getErrorMessage(e) }),
    );
    return () => {
      live = false;
    };
  }, [toolId]);

  if (!result || result.id !== toolId) return <AppSkeleton className="h-32 rounded-xl" />;
  if (result.error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {result.error}
      </p>
    );
  if (!result.entries?.length) return <p className="text-sm text-muted-foreground">{t("admin.testing.noHistory")}</p>;

  return (
    <ol data-testid="testing-history" className="space-y-3 border-l border-border pl-4">
      {result.entries.map((e, i) => {
        const facts: [string, string | null | undefined][] = [
          [t("admin.testing.field.remarks"), e.remarks],
          [t("admin.testing.field.expected"), e.expected],
          [t("admin.testing.field.actual"), e.actual],
          [t("admin.testing.field.issueType"), e.issueType && t(`admin.testing.issue.${e.issueType}`)],
          [t("admin.testing.field.severity"), e.severity && t(`admin.testing.level.${e.severity}`)],
          [t("admin.testing.field.retestReason"), e.retestReason],
          [t("admin.testing.field.toolVersion"), e.toolVersion],
          [t("admin.testing.field.gitCommit"), e.gitCommit],
          [
            t("admin.testing.checklist"),
            e.checklist &&
              Object.entries(e.checklist)
                .map(([k, v]) => `${t(`admin.testing.item.${k.replace(".", "_")}`)}: ${t(`admin.testing.status.${v}`)}`)
                .join("; "),
          ],
        ];
        return (
          <li key={`${e.at}-${i}`} className="space-y-1 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{t(`admin.testing.source.${e.source}`)}</span>
              {e.previousStatus && <TestStatusBadge status={e.previousStatus} />}
              {e.previousStatus && <span aria-hidden="true">→</span>}
              {e.newStatus && <TestStatusBadge status={e.newStatus} />}
              <span className="text-xs text-muted-foreground">
                {dateTimeFormat(e.at)}
                {e.testedBy ? ` · ${e.testedBy}` : ""}
              </span>
            </div>
            {facts
              .filter(([, v]) => v)
              .map(([label, v]) => (
                <p key={label} className="break-words text-muted-foreground">
                  <span className="font-medium text-foreground">{label}:</span> {v}
                </p>
              ))}
          </li>
        );
      })}
    </ol>
  );
}
