"use client";

/* Admin Tool Studio: FAQs (EN / KH). Add / edit inside EntityFormModal, filterable & route-synced, with numeric sortOrder. */
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, FilterX, Search, Trash2, X } from "lucide-react";
import { FieldShell, FormSection, SelectInput, TextInput } from "@/components/admin/entity-fields";
import { ActionButton } from "@/components/button/action-button";
import { AppButton, AppCard, AppCardContent, AppCardHeader, AppCardTitle, AppInput } from "@/components/custom";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { showToast } from "@/components/shared/common/show-toast";
import { RichTextEditor } from "@/components/shared/editor/rich-text-editor";
import { ConfirmModal, EntityFormModal } from "@/components/shared/modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ListChange } from "@/lib/list-patch";
import type { AdminFaq } from "@/features/categories/categories.model";
import { errMsg, moved, stripHtml, studioApi } from "./studio-common";

/** Status filter values of the FAQ list. */
export type FaqStatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

interface Props {
  toolId: string;
  faqs: AdminFaq[];
  /** The write that just succeeded, so the loaded list can be patched. */
  onChanged?: (change: ListChange<AdminFaq>) => Promise<void> | void;
  search?: string;
  onSearchChange?: (v: string) => void;
  status?: FaqStatusFilter;
  onStatusChange?: (v: FaqStatusFilter) => void;
  modalMode?: "create" | "edit" | null;
  editingId?: string;
  onOpenCreate?: () => void;
  onOpenEdit?: (f: AdminFaq) => void;
  onCloseModal?: () => void;
}

const blank = (n: number): AdminFaq => ({
  id: null,
  questionEn: "",
  questionKh: "",
  answerHtmlEn: "",
  answerHtmlKh: "",
  sortOrder: n,
  active: true,
});

/** Studio tab to manage the FAQs of a tool. */
export function FaqTab({
  toolId,
  faqs,
  onChanged,
  search: ctrlSearch,
  onSearchChange,
  status: ctrlStatus,
  onStatusChange,
  modalMode: ctrlModalMode,
  editingId: ctrlEditingId,
  onOpenCreate,
  onOpenEdit,
  onCloseModal,
}: Props) {
  const { t } = useOptionalI18n();
  const [localSearch, setLocalSearch] = useState("");
  const [localStatus, setLocalStatus] = useState<FaqStatusFilter>("ALL");
  const [localModal, setLocalModal] = useState<{ mode: "create" | "edit" | null; id?: string }>({ mode: null });

  const search = ctrlSearch ?? localSearch;
  const setSearch = onSearchChange ?? setLocalSearch;
  const status = ctrlStatus ?? localStatus;
  const setStatus = onStatusChange ?? setLocalStatus;

  const modalMode = ctrlModalMode !== undefined ? ctrlModalMode : localModal.mode;
  const editingId = ctrlModalMode !== undefined ? ctrlEditingId : localModal.id;
  const openCreate = onOpenCreate ?? (() => setLocalModal({ mode: "create" }));
  const openEdit = onOpenEdit ?? ((f: AdminFaq) => setLocalModal({ mode: "edit", id: f.id ?? undefined }));
  const closeModal = onCloseModal ?? (() => setLocalModal({ mode: null }));

  const list = useMemo(() => [...faqs].sort((a, b) => a.sortOrder - b.sortOrder), [faqs]);
  const nextOrder = (list.at(-1)?.sortOrder ?? 0) + 1;

  const isFiltered = search.trim() !== "" || status !== "ALL";
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((f) => {
      if (status === "ACTIVE" && !f.active) return false;
      if (status === "INACTIVE" && f.active) return false;
      if (!q) return true;
      const hay = [f.questionEn, f.questionKh ?? "", stripHtml(f.answerHtmlEn), stripHtml(f.answerHtmlKh)].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [list, search, status]);

  const targetEdit = useMemo(
    () => (modalMode === "edit" && editingId ? (list.find((f) => f.id === editingId) ?? null) : null),
    [list, modalMode, editingId],
  );
  const modalOpen = modalMode === "create" || (modalMode === "edit" && !!targetEdit);

  const [draft, setDraft] = useState<AdminFaq>(() => blank(1));
  const [initialSnap, setInitialSnap] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [delTarget, setDelTarget] = useState<AdminFaq | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const init = modalMode === "create" ? blank(nextOrder) : { ...targetEdit! };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setDraft(init);
    setInitialSnap(JSON.stringify(init));
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the form resets when the dialog opens or the edited row changes
  }, [modalOpen, modalMode, editingId]);

  const run = async (fn: () => Promise<ListChange<AdminFaq>>, ok: string) => {
    setBusy(true);
    try {
      await onChanged?.(await fn());
      showToast.success(ok);
    } catch (e) {
      showToast.error(errMsg(e, t("admin.toolStudio.saveFailed")));
    } finally {
      setBusy(false);
    }
  };

  const move = (i: number, d: number) => {
    const next = moved(list, i, d);
    if (next === list) return;
    void run(async () => {
      await studioApi.reorderFaqs(
        toolId,
        next.map((f) => f.id as string),
      );
      return { type: "reorder", ids: next.map((f) => f.id as string) };
    }, t("admin.toolStudio.reordered"));
  };

  const submitModal = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (!draft.questionEn.trim() || !stripHtml(draft.answerHtmlEn)) {
      setFormError(t("admin.toolStudio.faqs.required"));
      return;
    }
    const sortOrder = Math.max(1, Number.isFinite(draft.sortOrder) && draft.sortOrder > 0 ? Math.trunc(draft.sortOrder) : 1);
    setSaving(true);
    setFormError(null);
    try {
      const row = await studioApi.saveFaq(toolId, { ...draft, sortOrder });
      await onChanged?.({ type: "save", row });
      showToast.success(t("admin.toolStudio.saved"));
      closeModal();
    } catch (err) {
      setFormError(errMsg(err, t("admin.toolStudio.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  const setField = <K extends keyof AdminFaq>(k: K, v: AdminFaq[K]) => setDraft((prev) => ({ ...prev, [k]: v }));

  const cardTitle = `${t("admin.toolStudio.faqs.heading")} (${filtered.length}${isFiltered ? ` / ${list.length}` : ""})`;

  return (
    <AppCard className="rounded-2xl border-border/80" data-testid="faq-tab">
      <AppCardHeader className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <AppCardTitle>{cardTitle}</AppCardTitle>
          <p className="text-xs text-muted-foreground">{t("admin.toolStudio.faqs.intro")}</p>
        </div>
        <AppButton className="h-[var(--control-md)] shrink-0" leftIcon={<Plus />} onClick={openCreate}>
          {t("admin.toolStudio.faqs.add")}
        </AppButton>
      </AppCardHeader>

      <AppCardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <AppInput
              aria-label={t("admin.toolStudio.searchFaqs")}
              placeholder={t("admin.toolStudio.searchFaqs")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-[var(--control-md)]"
              leftIcon={<Search className="h-4 w-4" />}
              rightElement={
                search ? (
                  <AppButton
                    bare
                    type="button"
                    aria-label={t("admin.toolStudio.clearFilters")}
                    onClick={() => setSearch("")}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </AppButton>
                ) : undefined
              }
            />
          </div>
          <div className="w-full sm:w-auto sm:[&_button[role=combobox]]:w-auto sm:[&_button[role=combobox]]:min-w-[9rem] sm:[&_button[role=combobox]]:max-w-[16rem]">
            <CustomSelect
              label={t("admin.toolStudio.statusFilter")}
              value={status}
              onValueChange={(v) => setStatus(v as FaqStatusFilter)}
              options={[
                { value: "ALL", label: t("admin.toolStudio.filterAll") },
                { value: "ACTIVE", label: t("admin.toolStudio.active") },
                { value: "INACTIVE", label: t("admin.toolStudio.inactive") },
              ]}
            />
          </div>
          {isFiltered && (
            <AppButton
              type="button"
              variant="ghost"
              size="icon"
              className="h-[var(--control-md)] w-[var(--control-md)] shrink-0 text-muted-foreground hover:text-foreground"
              aria-label={t("admin.toolStudio.clearFilters")}
              title={t("admin.toolStudio.clearFilters")}
              data-testid="filters-clear"
              onClick={() => {
                setSearch("");
                setStatus("ALL");
              }}
            >
              <FilterX className="h-4 w-4" />
            </AppButton>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("admin.toolStudio.faqs.empty")}
          </div>
        ) : (
          <div className="divide-y divide-border/70 rounded-xl border border-border/80">
            {filtered.map((f, idx) => {
              const fullIndex = list.findIndex((x) => x.id === f.id);
              return (
                <div key={f.id ?? idx} className="flex flex-wrap items-start gap-3 p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <span className="font-mono text-xs text-muted-foreground">#{f.sortOrder}</span>
                      <span>{f.questionEn}</span>
                      <span className={`text-xs font-medium ${f.active ? "text-success" : "text-warning"}`}>
                        {f.active ? t("admin.toolStudio.active") : t("admin.toolStudio.inactive")}
                      </span>
                    </p>
                    {f.questionKh && (
                      <p lang="km" className="text-sm text-muted-foreground">
                        {f.questionKh}
                      </p>
                    )}
                    <p className="line-clamp-2 text-xs text-muted-foreground">{stripHtml(f.answerHtmlEn)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ActionButton
                      aria-label={t("admin.toolStudio.moveUp")}
                      icon={<ArrowUp className="h-4 w-4" />}
                      tooltip={t("admin.toolStudio.moveUp")}
                      disabled={busy || isFiltered || fullIndex <= 0}
                      onClick={() => move(fullIndex, -1)}
                    />
                    <ActionButton
                      aria-label={t("admin.toolStudio.moveDown")}
                      icon={<ArrowDown className="h-4 w-4" />}
                      tooltip={t("admin.toolStudio.moveDown")}
                      disabled={busy || isFiltered || fullIndex >= list.length - 1}
                      onClick={() => move(fullIndex, 1)}
                    />
                    <ActionButton
                      aria-label={f.active ? t("admin.toolStudio.deactivate") : t("admin.toolStudio.activate")}
                      icon={f.active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      tooltip={f.active ? t("admin.toolStudio.deactivate") : t("admin.toolStudio.activate")}
                      disabled={busy}
                      onClick={() =>
                        void run(
                          async () => ({ type: "save", row: await studioApi.saveFaq(toolId, { ...f, active: !f.active }) }),
                          t("admin.toolStudio.saved"),
                        )
                      }
                    />
                    <ActionButton
                      aria-label={t("admin.toolStudio.edit")}
                      icon={<Pencil className="h-4 w-4" />}
                      tooltip={t("admin.toolStudio.edit")}
                      onClick={() => openEdit(f)}
                    />
                    <ActionButton
                      aria-label={t("admin.toolStudio.delete")}
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip={t("admin.toolStudio.delete")}
                      variant="destructive"
                      onClick={() => setDelTarget(f)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AppCardContent>

      <EntityFormModal
        isOpen={modalOpen}
        onClose={closeModal}
        isCreate={modalMode === "create"}
        entityName={t("entities.faq")}
        size="2xl"
        isSubmitting={saving}
        isDirty={JSON.stringify(draft) !== initialSnap}
        error={formError}
        onSubmit={submitModal}
        title={modalMode === "create" ? t("admin.toolStudio.faqs.add") : t("admin.toolStudio.faqs.edit")}
      >
        <div className="space-y-5">
          <FormSection title={modalMode === "create" ? t("admin.toolStudio.faqs.add") : t("admin.toolStudio.faqs.edit")}>
            <SelectInput
              id="q-active"
              label={t("admin.toolStudio.faqs.active")}
              value={draft.active ? "active" : "inactive"}
              onChange={(v) => setField("active", v === "active")}
              disabled={saving}
              options={[
                { value: "active", label: t("admin.toolStudio.active") },
                { value: "inactive", label: t("admin.toolStudio.inactive") },
              ]}
            />
            <TextInput
              id="q-sort"
              type="number"
              min={1}
              step={1}
              label={t("admin.toolStudio.sortOrder")}
              value={draft.sortOrder > 0 ? String(draft.sortOrder) : ""}
              onChange={(v) => setField("sortOrder", v === "" ? 0 : Math.max(1, parseInt(v, 10) || 1))}
              disabled={saving}
            />
            <TextInput
              id="q-en"
              label={t("admin.toolStudio.faqs.questionEn")}
              value={draft.questionEn}
              onChange={(v) => setField("questionEn", v)}
              disabled={saving}
              required
            />
            <TextInput
              id="q-kh"
              label={t("admin.toolStudio.faqs.questionKh")}
              lang="km"
              value={draft.questionKh ?? ""}
              onChange={(v) => setField("questionKh", v)}
              disabled={saving}
            />
            <FieldShell label={t("admin.toolStudio.faqs.answerEn")} className="md:col-span-2">
              <RichTextEditor
                label={t("admin.toolStudio.faqs.answerEn")}
                value={draft.answerHtmlEn}
                onChange={(v) => setField("answerHtmlEn", v)}
                disabled={saving}
                minHeight={160}
              />
            </FieldShell>
            <FieldShell label={t("admin.toolStudio.faqs.answerKh")} className="md:col-span-2">
              <RichTextEditor
                label={t("admin.toolStudio.faqs.answerKh")}
                value={draft.answerHtmlKh ?? ""}
                onChange={(v) => setField("answerHtmlKh", v)}
                disabled={saving}
                minHeight={160}
              />
            </FieldShell>
          </FormSection>
        </div>
      </EntityFormModal>

      <ConfirmModal
        isOpen={!!delTarget}
        onClose={() => setDelTarget(null)}
        variant="danger"
        title={t("admin.toolStudio.faqs.deleteTitle")}
        description={t("admin.toolStudio.faqs.deleteDesc")}
        itemName={delTarget?.questionEn}
        confirmLabel={t("admin.toolStudio.delete")}
        onConfirm={async () => {
          if (!delTarget?.id) return;
          await studioApi.deleteFaq(toolId, delTarget.id);
          await onChanged?.({ type: "remove", id: delTarget.id });
          showToast.success(t("admin.toolStudio.deleted"));
          setDelTarget(null);
        }}
      />
    </AppCard>
  );
}
