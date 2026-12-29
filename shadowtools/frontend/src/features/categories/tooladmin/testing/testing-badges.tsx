/* Status badges used by the table, the summary and the review drawer: same icon and colour everywhere. */
"use client";

import { AlertTriangle, Ban, CheckCircle2, Circle, CircleDashed, Clock, Minus, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { OverallStatus, TestStatus } from "./testing.model";

const TONE = {
  success: "bg-success/10 text-success",
  danger: "bg-destructive/10 text-destructive",
  warning: "bg-warning/10 text-warning",
  info: "bg-info/10 text-info",
  muted: "bg-muted text-muted-foreground",
};

const LOOK: Record<TestStatus | OverallStatus, [keyof typeof TONE, typeof Circle]> = {
  NOT_TESTED: ["muted", CircleDashed],
  IN_PROGRESS: ["info", Clock],
  PASSED: ["success", CheckCircle2],
  FAILED: ["danger", XCircle],
  PARTIAL: ["warning", AlertTriangle],
  BLOCKED: ["danger", Ban],
  RETEST_REQUIRED: ["warning", RotateCcw],
  NOT_APPLICABLE: ["muted", Minus],
  FULLY_VERIFIED: ["success", ShieldCheck],
  MANUAL_PENDING: ["info", Clock],
  PENDING: ["muted", Circle],
};

export function TestStatusBadge({ status, title }: { status: TestStatus | OverallStatus; title?: string }) {
  const { t } = useOptionalI18n();
  const [tone, Icon] = LOOK[status] ?? LOOK.NOT_TESTED;
  const label = t(`admin.testing.status.${status}`);
  return (
    <span
      data-status={status}
      title={title ?? t(`admin.testing.statusHelp.${status}`)}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TONE[tone])}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
