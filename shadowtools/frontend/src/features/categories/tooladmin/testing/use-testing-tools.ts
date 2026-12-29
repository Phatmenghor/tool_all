/* State and actions of test management on the admin tools page. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRouter } from "@/hooks/use-router";
import { ROUTES } from "@/constants/app-routes/routes";
import { getErrorMessage } from "@/lib/errors";
import { useAppDispatch } from "@/redux/store";
import { patchToolRow, toolsActions, type ToolFilters } from "../store/slice/tooladmin-slices";
import { testingQuery } from "./testing-filters";
import { downloadTestingExport, statsRows } from "./testing-export";
import type { QuickRequest } from "./testing-quick-dialog";
import type { RowAction } from "./testing-columns";
import type { ExportScope } from "./testing-toolbar";
import type { ReviewTab } from "./testing-review-sheet";
import {
  bulkTestingAction,
  exportTestingCsv,
  fetchTestingDetail,
  fetchTestingStats,
  fetchTestingTools,
  importTestingEvidence,
  saveManualReview,
} from "./testing.service";
import {
  BULK_LIMIT,
  MAX_PAGE_SIZE,
  RETEST_REASON_MAX,
  hasFailedItem,
  passAllApplicable,
  statusChange,
  reviewFromDetail,
  type BulkAction,
  type TestingRow,
  type TestingStats,
  type ToolRow,
} from "./testing.model";

const SCROLL_KEY = "admin.tools.scroll";

export function rememberScroll() {
  window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
}

/** A detail response also carries the form's fields, which do not belong in a table row. */
const DETAIL_ONLY = new Set(["checklist", "applicable", "draft", "expected", "actual", "suggestions", "hasAttachment", "automatedEvidence"]);
const withoutDetail = (row: TestingRow) =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !DETAIL_ONLY.has(key))) as unknown as TestingRow;

interface Options {
  filters: ToolFilters;
  search: string;
  sort?: { sortBy: string; sortDirection: string };
  content: ToolRow[];
  totalPages: number;
  loading: boolean;
  reload: () => void;
}

export function useTestingTools({ filters, search, sort, content, totalPages, loading, reload }: Options) {
  const { t } = useOptionalI18n();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [sheet, setSheet] = useState<{ id: string; tab: ReviewTab } | null>(null);
  const [quick, setQuick] = useState<QuickRequest | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [stats, setStats] = useState<{ key: string; data: TestingStats | null; error: string | null } | null>(null);
  const [statsTick, setStatsTick] = useState(0);
  /** Tools already shown in the drawer, so "next" never returns to them. */
  const seen = useRef(new Set<string>());

  const query = useCallback(
    (pageNo = filters.pageNo) => testingQuery({ ...filters, pageNo }, search.trim(), sort),
    [filters, search, sort],
  );

  // counters cover the whole matching set, so page and sort are not part of the key
  const statsBody = JSON.stringify({ ...testingQuery(filters, search.trim()), pageNo: 1, pageSize: 1 });
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      fetchTestingStats(JSON.parse(statsBody)).then(
        (data) => live && setStats({ key: statsBody, data, error: null }),
        (e) => live && setStats({ key: statsBody, data: null, error: getErrorMessage(e) }),
      );
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [statsBody, statsTick]);
  const refreshStats = () => setStatsTick((n) => n + 1);

  // back from a tool page: return to where the list was
  useEffect(() => {
    const saved = window.sessionStorage.getItem(SCROLL_KEY);
    if (saved === null || loading || !content.length) return;
    window.sessionStorage.removeItem(SCROLL_KEY);
    window.requestAnimationFrame(() => window.scrollTo({ top: Number(saved) }));
  }, [loading, content.length]);

  const applyRow = (row: TestingRow) => {
    const { toolStatus, ...rest } = withoutDetail(row);
    dispatch(patchToolRow({ ...rest, ...(toolStatus && { toolStatus, status: toolStatus }), id: row.toolId }));
    refreshStats();
  };

  const openSheet = (id: string, tab: ReviewTab = "review") => {
    seen.current.add(id);
    setSheet({ id, tab });
  };

  const step = async (direction: 1 | -1) => {
    const index = content.findIndex((r) => r.toolId === sheet?.id);
    const local = index >= 0 ? content[index + direction] : undefined;
    if (local) return openSheet(local.toolId);
    // rows at or above the current one are behind us, even when the drawer never showed them
    const behind = new Set(content.slice(0, index + 1).map((r) => r.toolId));
    try {
      // forwards, the current page is asked again first: reviewed tools may have left the filtered list
      for (let pageNo = direction === 1 ? filters.pageNo : filters.pageNo - 1; pageNo >= 1; pageNo += direction) {
        const page = await fetchTestingTools(query(pageNo));
        const row = direction === 1 ? page.content.find((r) => !seen.current.has(r.toolId) && !behind.has(r.toolId)) : page.content[page.content.length - 1];
        if (row) {
          if (pageNo === filters.pageNo) reload();
          else dispatch(toolsActions.setPageNo(pageNo));
          return openSheet(row.toolId);
        }
        if (direction === -1 || pageNo >= page.totalPages || pageNo >= Math.max(totalPages, page.totalPages)) break;
      }
      showToast.info(t(direction === 1 ? "admin.testing.noNext" : "admin.testing.noPrevious"));
    } catch (e) {
      showToast.error(getErrorMessage(e));
    }
  };

  const select = (ids: string[], on: boolean) =>
    setSelected((old) => {
      const next = new Set(old);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  /** Saves a quick status on top of what is stored. */
  const quickSave = async (row: ToolRow, status: "FAILED" | "PARTIAL", remarks: string) => {
    const detail = await fetchTestingDetail(row.toolId);
    const review = reviewFromDetail(detail);
    applyRow(await saveManualReview(row.toolId, { ...review, ...statusChange(status, review.retestRequired), remarks: remarks || review.remarks }));
    showToast.success(t("admin.testing.saved"));
  };

  const run = async (ids: string[], action: BulkAction, extra: { reason?: string; priority?: string } = {}) => {
    let processed = 0;
    let skipped = 0;
    try {
      for (let i = 0; i < ids.length; i += BULK_LIMIT) {
        setProgress(t("admin.testing.progressText", { done: i, total: ids.length }));
        const result = await bulkTestingAction({ toolIds: ids.slice(i, i + BULK_LIMIT), action, ...extra });
        processed += result.processed;
        skipped += result.skipped;
      }
      showToast.success(t("admin.testing.bulkDone", { processed, skipped }));
    } finally {
      setProgress(null);
      reload();
      refreshStats();
    }
  };

  const onBulk = (action: BulkAction) => {
    const ids = [...selected];
    setQuick({
      title: t(`admin.testing.bulk.${action}`),
      description: t("admin.testing.selected", { count: ids.length }),
      reason: action === "RETEST" ? "required" : undefined,
      reasonMax: RETEST_REASON_MAX,
      priority: action === "SET_PRIORITY",
      run: ({ reason, priority }) =>
        run(ids, action, {
          ...(action === "RETEST" && { reason }),
          ...(action === "SET_PRIORITY" && { priority }),
        }),
    });
  };

  /** Runs automated tests for every tool of the current filters in one testing state. */
  const runMatching = (quickFilter: "FAILED" | "NEVER_TESTED", titleKey: string) =>
    setQuick({
      title: t(titleKey),
      description: t("admin.testing.runMatchingConfirm"),
      run: async () => {
        const ids: string[] = [];
        for (let pageNo = 1; ; pageNo++) {
          const page = await fetchTestingTools({ ...query(pageNo), quickFilter, pageSize: MAX_PAGE_SIZE });
          ids.push(...page.content.map((r) => r.toolId));
          if (pageNo >= page.totalPages) break;
        }
        if (ids.length) await run(ids, "RUN_AUTOMATED");
        else showToast.info(t("admin.tools.empty"));
      },
    });

  const onExport = async (scope: ExportScope, format: "csv" | "xlsx") => {
    setProgress(t("admin.testing.exporting"));
    try {
      const body =
        scope === "all" ? { quickFilter: "ALL" } : scope === "selected" ? { quickFilter: "ALL", toolIds: [...selected] } : query(1);
      const [csv, totals] = await Promise.all([exportTestingCsv(body), fetchTestingStats(body)]);
      await downloadTestingExport(csv, format, statsRows(totals, t));
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.testing.exportFailed")));
    } finally {
      setProgress(null);
    }
  };

  const onImport = () =>
    setQuick({
      title: t("admin.testing.import"),
      description: t("admin.testing.importConfirm"),
      run: async () => {
        const result = await importTestingEvidence();
        const unknown = Array.isArray(result.unknownSlugs) ? result.unknownSlugs.length : result.unknownSlugs;
        showToast.success(
          t("admin.testing.imported", {
            imported: result.imported,
            unchanged: result.unchanged,
            unknown,
            retest: result.retestFlagged,
          }),
        );
        reload();
        refreshStats();
      },
    });

  const onAction = async (action: RowAction, row: ToolRow) => {
    const item = { itemName: row.name };
    try {
      switch (action) {
        case "open":
          rememberScroll();
          return router.push(ROUTES.PUBLIC.TOOL(row.slug));
        case "openTab":
          return void window.open(ROUTES.PUBLIC.TOOL(row.slug), "_blank", "noopener");
        case "edit":
          rememberScroll();
          return router.push(ROUTES.DASHBOARD.TOOL_EDIT(row.slug));
        case "update":
        case "details":
          return openSheet(row.toolId);
        case "history":
          return openSheet(row.toolId, "history");
        case "passed": {
          const detail = await fetchTestingDetail(row.toolId);
          const review = reviewFromDetail(detail);
          // a recorded failure is never overwritten from the listing: it has to be looked at
          if (hasFailedItem(review.checklist)) {
            showToast.warning(t("admin.testing.reviewFailuresFirst"));
            return openSheet(row.toolId);
          }
          return setQuick({
            ...item,
            title: t("admin.testing.actions.passed"),
            description: t("admin.testing.passAllConfirm"),
            confirmLabel: t("admin.testing.iVerified"),
            run: async () => {
              applyRow(await saveManualReview(row.toolId, passAllApplicable(review)));
              showToast.success(t("admin.testing.saved"));
            },
          });
        }
        case "failed":
        case "partial":
          return setQuick({
            ...item,
            title: t(`admin.testing.actions.${action}`),
            description: t("admin.testing.quickStatusHelp"),
            reason: action === "failed" ? "required" : "optional",
            run: ({ reason }) => quickSave(row, action === "failed" ? "FAILED" : "PARTIAL", reason),
          });
        case "retest":
          return setQuick({
            ...item,
            title: t("admin.testing.actions.retest"),
            description: t("admin.testing.retestHelp"),
            reason: "required",
            reasonMax: RETEST_REASON_MAX,
            run: async ({ reason }) => {
              await bulkTestingAction({ toolIds: [row.toolId], action: "RETEST", reason });
              applyRow(await fetchTestingDetail(row.toolId));
              showToast.success(t("admin.testing.saved"));
            },
          });
        case "run":
          await bulkTestingAction({ toolIds: [row.toolId], action: "RUN_AUTOMATED" });
          return showToast.success(t("admin.testing.queued"));
      }
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.testing.saveFailed")));
    }
  };

  return {
    selected,
    select,
    clearSelection: () => setSelected(new Set()),
    sheet,
    openSheet,
    closeSheet: () => setSheet(null),
    step,
    applyRow,
    quick,
    closeQuick: () => setQuick(null),
    progress,
    stats: stats?.data ?? null,
    statsError: stats?.error ?? null,
    statsLoading: stats?.key !== statsBody,
    refreshStats,
    onAction,
    onBulk,
    runMatching,
    onExport,
    onImport,
  };
}
