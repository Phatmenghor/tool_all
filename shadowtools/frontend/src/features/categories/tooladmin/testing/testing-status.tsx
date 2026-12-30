/* The two testing statuses of the admin tools page ("Auto testing done" / "Manual testing done"): filter, cell and row actions. */
"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { useAppDispatch } from "@/redux/store";
import { patchToolRow, type ToolFilters } from "../store/slice/tooladmin-slices";
import { TESTING_DEFAULT_FILTERS } from "./testing-filters";
import { showWindowsRemark, WindowsRemark } from "./testing-platform";
import type { QuickRequest } from "./testing-quick-dialog";
import { bulkTestingAction, fetchTestingDetail, saveManualReview } from "./testing.service";
import { hasFailedItem, passAllApplicable, reviewFromDetail, type TestingRow, type ToolRow } from "./testing.model";

export type TestingChoice = "ALL" | "AUTO" | "MANUAL";

export const isAutoDone = (row: Pick<TestingRow, "automatedStatus">) => row.automatedStatus === "PASSED";
/** A manual pass with a pending retest no longer counts. */
export const isManualDone = (row: Pick<TestingRow, "manualStatus" | "retestRequired">) =>
  row.manualStatus === "PASSED" && !row.retestRequired;

export const testingChoice = (f: Pick<ToolFilters, "automatedStatus" | "manualStatus">): TestingChoice =>
  f.manualStatus === "PASSED" ? "MANUAL" : f.automatedStatus === "PASSED" ? "AUTO" : "ALL";

/** The filter fields one choice stands for (the same rule as the cell). */
export const testingChoiceFilters = (choice: TestingChoice) => ({
  automatedStatus: choice === "AUTO" ? "PASSED" : "ALL",
  manualStatus: choice === "MANUAL" ? "PASSED" : "ALL",
});

/** Only what the page can show is sent: testing filters remembered from an older view would be invisible. */
export function visibleFilters(f: ToolFilters): ToolFilters {
  const choice = testingChoice(f);
  return {
    ...f,
    ...TESTING_DEFAULT_FILTERS,
    subcategorySlug: f.subcategorySlug,
    ...testingChoiceFilters(choice),
    retestRequired: choice === "MANUAL" ? "NO" : "ALL",
  };
}

/** The done statuses of one tool; "---" when it has neither. */
export function TestingCell({ row, windows = false }: { row: ToolRow; windows?: boolean }) {
  const { t } = useOptionalI18n();
  const done = [isAutoDone(row) && "auto", isManualDone(row) && "manual"].filter(Boolean) as string[];
  return (
    <div className="flex flex-col items-start gap-1">
      {done.map((kind) => (
        <span
          key={kind}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success"
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t(`admin.testing.done.${kind}`)}
        </span>
      ))}
      {done.length === 0 && <span className="text-sm text-muted-foreground">---</span>}
      {showWindowsRemark(row, windows) && <WindowsRemark />}
    </div>
  );
}

const SCROLL_KEY = "admin.tools.scroll";

export function rememberScroll() {
  window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
}

/** Back from a tool page: return to where the list was. */
export function useRestoreScroll(loading: boolean, rows: number) {
  useEffect(() => {
    const saved = window.sessionStorage.getItem(SCROLL_KEY);
    if (saved === null || loading || !rows) return;
    window.sessionStorage.removeItem(SCROLL_KEY);
    window.requestAnimationFrame(() => window.scrollTo({ top: Number(saved) }));
  }, [loading, rows]);
}

/** The two row actions: mark the manual test done (after a confirmation) and queue the automated test. */
export function useTestingStatusActions() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const [quick, setQuick] = useState<QuickRequest | null>(null);

  const applyRow = (row: TestingRow) =>
    dispatch(
      patchToolRow({
        id: row.toolId,
        automatedStatus: row.automatedStatus,
        manualStatus: row.manualStatus,
        overallStatus: row.overallStatus,
        retestRequired: row.retestRequired,
        lastTestedAt: row.lastTestedAt,
        testedBy: row.testedBy,
        version: row.version,
      }),
    );

  const markManualDone = async (row: ToolRow) => {
    try {
      const review = reviewFromDetail(await fetchTestingDetail(row.toolId));
      // a recorded failure is never overwritten from the listing
      if (row.manualStatus === "FAILED" || hasFailedItem(review.checklist)) {
        return void showToast.warning(t("admin.testing.done.hasFailure"));
      }
      setQuick({
        itemName: row.name,
        title: t("admin.testing.done.markManual"),
        description: t("admin.testing.passAllConfirm"),
        confirmLabel: t("admin.testing.iVerified"),
        run: async () => {
          const saved = await saveManualReview(row.toolId, passAllApplicable(review));
          applyRow(saved);
          if (saved.retestRequired) showToast.warning(t("admin.testing.done.retestPending"));
          else showToast.success(t("admin.testing.saved"));
        },
      });
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.testing.saveFailed")));
    }
  };

  const runAutoTest = async (row: ToolRow) => {
    try {
      await bulkTestingAction({ toolIds: [row.toolId], action: "RUN_AUTOMATED" });
      showToast.success(t("admin.testing.queued"));
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.testing.saveFailed")));
    }
  };

  return { quick, closeQuick: () => setQuick(null), markManualDone, runAutoTest };
}
