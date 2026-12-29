/* Review drawer of one tool: facts, checklist, form, history and the fast save / next / previous flow. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppAlert,
  AppButton,
  AppCheckbox,
  AppInput,
  AppNativeSelect,
  AppSheet,
  AppSheetContent,
  AppSheetDescription,
  AppSheetHeader,
  AppSheetTitle,
  AppSkeleton,
  AppTabs,
  AppTextarea,
} from "@/components/custom";
import { ConfirmModal } from "@/components/shared/modal/confirm-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { TestStatusBadge } from "./testing-badges";
import { TestingHistory } from "./testing-history";
import { fetchTestingAttachment, fetchTestingDetail, isStaleVersion, saveManualReview, uploadTestingAttachment } from "./testing.service";
import {
  CHECKLIST_GROUPS,
  ISSUE_TYPES,
  ITEM_VALUES,
  SEVERITIES,
  TEST_STATUSES,
  passAllApplicable,
  reviewFromDetail,
  reviewProblem,
  statusChange,
  type ItemValue,
  type ManualReview,
  type TestStatus,
  type TestingDetail,
  type TestingRow,
} from "./testing.model";

export type ReviewTab = "review" | "history";
const MAX_ATTACHMENT = 2 * 1024 * 1024;

export interface TestingReviewSheetProps {
  /** The tool under review; null closes the drawer. */
  toolId: string | null;
  initialTab?: ReviewTab;
  onClose: () => void;
  onSaved: (row: TestingRow) => void;
  /** Moves to the neighbouring tool of the current filtered, sorted list. */
  onStep: (direction: 1 | -1) => void | Promise<void>;
}

export function TestingReviewSheet({ toolId, initialTab = "review", onClose, onSaved, onStep }: TestingReviewSheetProps) {
  const { t } = useOptionalI18n();
  /** The open review's unsaved-work guard, so Escape, the overlay and the X button ask too. */
  const closeGuardRef = useRef<((go: () => void) => void) | null>(null);
  const close = () => (closeGuardRef.current ? closeGuardRef.current(onClose) : onClose());
  return (
    <AppSheet open={!!toolId} onOpenChange={(open) => !open && close()}>
      <AppSheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl" data-testid="testing-sheet">
        {toolId ? (
          <ReviewBody
            key={toolId}
            toolId={toolId}
            initialTab={initialTab}
            closeGuardRef={closeGuardRef}
            onClose={onClose}
            onSaved={onSaved}
            onStep={onStep}
          />
        ) : (
          <AppSheetTitle>{t("admin.testing.reviewTitle")}</AppSheetTitle>
        )}
      </AppSheetContent>
    </AppSheet>
  );
}

function ReviewBody({
  toolId,
  initialTab,
  onClose,
  onSaved,
  onStep,
  closeGuardRef,
}: Omit<TestingReviewSheetProps, "toolId" | "initialTab"> & {
  toolId: string;
  initialTab: ReviewTab;
  closeGuardRef: React.RefObject<((go: () => void) => void) | null>;
}) {
  const { t } = useOptionalI18n();
  const [detail, setDetail] = useState<TestingDetail | null>(null);
  const [form, setForm] = useState<ManualReview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<string>(initialTab);
  const [confirmAll, setConfirmAll] = useState(false);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await fetchTestingDetail(toolId);
      setDetail(d);
      setForm(reviewFromDetail(d));
      setLoadError(null);
      setStale(false);
      setDirty(false);
    } catch (e) {
      setLoadError(getErrorMessage(e));
    }
  }, [toolId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request resolves
    void load();
  }, [load]);

  const edit = (patch: Partial<ManualReview>) => {
    setForm((f) => (f ? { ...f, ...patch } : f));
    setProblem(null);
    setDirty(true);
  };

  /** Saves the form; returns true when the server accepted it. */
  const save = async (over: Partial<ManualReview> = {}): Promise<boolean> => {
    if (!form || busy) return false;
    const review = { ...form, ...over };
    const bad = reviewProblem(review);
    if (bad) {
      setProblem(t(`admin.testing.errors.${bad}`));
      return false;
    }
    setBusy(true);
    try {
      const row = await saveManualReview(toolId, review);
      setForm({ ...review, version: row.version, confirmedPersonally: false });
      setDetail((d) => (d ? { ...d, ...row } : d));
      setDirty(false);
      setProblem(null);
      onSaved(row);
      showToast.success(t(review.draft ? "admin.testing.draftSaved" : "admin.testing.saved"));
      return true;
    } catch (e) {
      if (isStaleVersion(e)) setStale(true);
      else setProblem(getErrorMessage(e, t("admin.testing.saveFailed")));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveAndNext = async () => {
    if (await save({ draft: false })) await onStep(1);
  };

  /** Asks before unsaved work is thrown away. */
  const guard = (go: () => void) => (dirty ? setLeaving(() => go) : go());

  const keys = useRef({ save, saveAndNext, guard });
  useEffect(() => {
    keys.current = { save, saveAndNext, guard };
    closeGuardRef.current = guard;
  });
  useEffect(
    () => () => {
      closeGuardRef.current = null;
    },
    [closeGuardRef],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void keys.current.saveAndNext();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void keys.current.save({ draft: false });
      } else if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        keys.current.guard(() => void onStep(e.key === "ArrowDown" ? 1 : -1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStep]);

  const attach = async (file: File | undefined) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > MAX_ATTACHMENT) {
      setProblem(t("admin.testing.errors.attachment"));
      return;
    }
    try {
      await uploadTestingAttachment(toolId, file);
      setDetail((d) => (d ? { ...d, hasAttachment: true } : d));
      showToast.success(t("admin.testing.attached"));
    } catch (e) {
      setProblem(getErrorMessage(e, t("admin.testing.saveFailed")));
    }
  };

  const viewAttachment = async () => {
    try {
      const url = URL.createObjectURL(await fetchTestingAttachment(toolId));
      window.open(url, "_blank", "noopener");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setProblem(getErrorMessage(e));
    }
  };

  if (!detail || !form) {
    return (
      <div className="space-y-3 p-6">
        <AppSheetTitle>{t("admin.testing.reviewTitle")}</AppSheetTitle>
        {loadError ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>{loadError}</p>
            <AppButton variant="outline" size="sm" onClick={() => void load()}>
              {t("common.retry")}
            </AppButton>
          </div>
        ) : (
          <AppSkeleton className="h-64 rounded-xl" />
        )}
      </div>
    );
  }

  const publicUrl = `/${detail.slug}`;
  const facts: [string, React.ReactNode][] = [
    [t("admin.testing.field.toolId"), detail.toolId],
    [t("admin.common.category"), [detail.categoryName, detail.subcategoryName, detail.groupName].filter(Boolean).join(" / ")],
    [
      t("admin.testing.field.url"),
      <a key="url" href={publicUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
        {publicUrl}
      </a>,
    ],
    [t("admin.testing.col.automated"), <TestStatusBadge key="a" status={detail.automatedStatus} />],
    [t("admin.testing.col.manual"), <TestStatusBadge key="m" status={detail.manualStatus} />],
    [t("admin.testing.col.overall"), <TestStatusBadge key="o" status={detail.overallStatus} />],
    [t("admin.testing.col.lastTested"), detail.lastTestedAt ? dateTimeFormat(detail.lastTestedAt) : "—"],
    [t("admin.testing.col.testedBy"), detail.testedBy || "—"],
    [t("admin.testing.field.toolVersion"), detail.toolVersion || "—"],
    [t("admin.testing.field.previousRemarks"), detail.remarks || "—"],
  ];
  if (detail.retestReason) facts.push([t("admin.testing.field.retestReason"), detail.retestReason]);
  if (detail.automatedEvidence?.note) facts.push([t("admin.testing.field.evidence"), detail.automatedEvidence.note]);

  const option = (ns: string) => (value: string) => ({ value, label: t(`admin.testing.${ns}.${value}`) });
  const optional = [{ value: "", label: t("admin.common.notSet") }];
  const text = (field: "expected" | "actual" | "remarks" | "suggestions") => (
    <label className="block space-y-1 text-xs font-medium text-muted-foreground">
      {t(`admin.testing.field.${field}`)}
      <AppTextarea rows={2} maxLength={4000} value={form[field]} onChange={(e) => edit({ [field]: e.target.value })} />
    </label>
  );

  return (
    <>
      <AppSheetHeader className="border-b border-border px-5 py-3 pr-14">
        <AppSheetTitle className="truncate">{detail.name}</AppSheetTitle>
        <AppSheetDescription className="truncate text-xs">{detail.slug}</AppSheetDescription>
      </AppSheetHeader>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {stale && (
          <AppAlert variant="destructive">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {t("admin.testing.errors.stale")}
              <AppButton variant="outline" size="sm" onClick={() => void load()}>
                {t("admin.testing.reload")}
              </AppButton>
            </div>
          </AppAlert>
        )}
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>

        <AppTabs
          value={tab}
          onValueChange={setTab}
          items={[
            { value: "review", label: t("admin.testing.tabReview") },
            { value: "history", label: t("admin.testing.tabHistory") },
          ]}
        />

        {tab === "history" ? (
          <TestingHistory toolId={toolId} />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                {t("admin.testing.col.manual")}
                <AppNativeSelect
                  className="w-full"
                  value={form.status}
                  onChange={(e) => edit(statusChange(e.target.value as TestStatus, form.retestRequired))}
                  options={TEST_STATUSES.map(option("status"))}
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                {t("admin.testing.field.issueType")}
                <AppNativeSelect
                  className="w-full"
                  value={form.issueType ?? ""}
                  onChange={(e) => edit({ issueType: e.target.value || null })}
                  options={[...optional, ...ISSUE_TYPES.map(option("issue"))]}
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                {t("admin.testing.field.severity")}
                <AppNativeSelect
                  className="w-full"
                  value={form.severity ?? ""}
                  onChange={(e) => edit({ severity: e.target.value || null })}
                  options={[...optional, ...SEVERITIES.map(option("level"))]}
                />
              </label>
            </div>

            <AppButton variant="outline" size="sm" onClick={() => setConfirmAll(true)}>
              {t("admin.testing.passAll")}
            </AppButton>

            {CHECKLIST_GROUPS.map((group) => {
              const items = group.keys.filter((k) => k in form.checklist);
              if (!items.length) return null;
              return (
                <fieldset key={group.id} className="rounded-xl border border-border/70 p-3">
                  <legend className="px-1 text-sm font-medium">{t(`admin.testing.group.${group.id}`)}</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {items.map((key) => (
                      <label key={key} className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0">{t(`admin.testing.item.${key.replace(".", "_")}`)}</span>
                        <AppNativeSelect
                          data-testid={`item-${key}`}
                          className="shrink-0"
                          value={form.checklist[key]}
                          onChange={(e) => edit({ checklist: { ...form.checklist, [key]: e.target.value as ItemValue } })}
                          options={ITEM_VALUES.map(option("status"))}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}

            {text("expected")}
            {text("actual")}
            {text("remarks")}
            {text("suggestions")}
            <p className="text-xs text-muted-foreground">{t("admin.testing.noSecrets")}</p>

            <div className="space-y-1">
              <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                {t("admin.testing.field.attachment")}
                <AppInput type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void attach(e.target.files?.[0])} />
              </label>
              {detail.hasAttachment && (
                <AppButton variant="outline" size="sm" onClick={() => void viewAttachment()}>
                  {t("admin.testing.viewAttachment")}
                </AppButton>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm">
              <AppCheckbox checked={form.retestRequired} onCheckedChange={(v) => edit({ retestRequired: v === true })} />
              {t("admin.testing.col.retest")}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <AppCheckbox checked={form.confirmedPersonally} onCheckedChange={(v) => edit({ confirmedPersonally: v === true })} />
              {t("admin.testing.confirmPersonal")}
            </label>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-border bg-muted/30 px-5 py-3">
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <AppButton variant="outline" size="sm" disabled={busy} onClick={() => guard(() => void onStep(-1))}>
            {t("admin.testing.previousTool")}
          </AppButton>
          <AppButton variant="outline" size="sm" disabled={busy} onClick={() => guard(() => void onStep(1))}>
            {t("admin.testing.nextTool")}
          </AppButton>
          <AppButton variant="outline" size="sm" onClick={() => window.open(publicUrl, "_blank", "noopener")}>
            {t("admin.testing.actions.open")}
          </AppButton>
          <span className="flex-1" />
          <AppButton variant="ghost" size="sm" onClick={() => guard(onClose)}>
            {t("common.cancel")}
          </AppButton>
          <AppButton variant="outline" size="sm" disabled={busy} onClick={() => edit({ ...statusChange("FAILED", form.retestRequired), confirmedPersonally: false })}>
            {t("admin.testing.actions.failed")}
          </AppButton>
          <AppButton variant="outline" size="sm" disabled={busy} onClick={() => void save({ draft: true })}>
            {t("admin.testing.saveDraft")}
          </AppButton>
          <AppButton variant="outline" size="sm" disabled={busy} onClick={() => void save({ draft: false })}>
            {t("admin.testing.save")}
          </AppButton>
          <AppButton size="sm" disabled={busy} onClick={() => void saveAndNext()}>
            {t("admin.testing.saveNext")}
          </AppButton>
        </div>
        <p className="text-xs text-muted-foreground">{t("admin.testing.shortcuts")}</p>
      </div>

      <ConfirmModal
        isOpen={confirmAll}
        onClose={() => setConfirmAll(false)}
        variant="warning"
        title={t("admin.testing.passAll")}
        description={t("admin.testing.passAllConfirm")}
        itemName={detail.name}
        confirmLabel={t("admin.testing.iVerified")}
        onConfirm={() => {
          edit(passAllApplicable(form));
          setConfirmAll(false);
        }}
      />
      <ConfirmModal
        isOpen={!!leaving}
        onClose={() => setLeaving(null)}
        variant="warning"
        title={t("common.unsavedChanges")}
        description={t("admin.testing.discard")}
        onConfirm={() => {
          setLeaving(null);
          leaving?.();
        }}
      />
    </>
  );
}
