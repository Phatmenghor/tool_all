"use client";

/* Admin Tool Studio: Guide & Content (EN / KH). Add / edit inside EntityFormModal, filterable & route-synced, with numeric sortOrder. */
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
import type { AdminSection } from "@/features/categories/categories.model";
import { SECTION_TYPES, errMsg, moved, stripHtml, studioApi, toKey } from "./studio-common";

/** Visibility filter values of the guide sections list. */
export type SectionVisibilityFilter = "ALL" | "VISIBLE" | "HIDDEN";

interface Props {
  toolId: string;
  sections: AdminSection[];
  /** The write that just succeeded, so the loaded list can be patched. */
  onChanged?: (change: ListChange<AdminSection>) => Promise<void> | void;
  search?: string;
  onSearchChange?: (v: string) => void;
  visibility?: SectionVisibilityFilter;
  onVisibilityChange?: (v: SectionVisibilityFilter) => void;
  modalMode?: "create" | "edit" | null;
  editingId?: string;
  onOpenCreate?: () => void;
  onOpenEdit?: (s: AdminSection) => void;
  onCloseModal?: () => void;
}

const blank = (n: number): AdminSection => ({
  id: null,
  sectionKey: "",
  sectionType: "HTML",
  titleEn: "",
  titleKh: "",
  bodyHtmlEn: "",
  bodyHtmlKh: "",
  sortOrder: n,
  visible: true,
});

/** Studio tab to manage the guide sections of a tool. */
export function GuideTab({
  toolId,
  sections,
  onChanged,
  search: ctrlSearch,
  onSearchChange,
  visibility: ctrlVisibility,
  onVisibilityChange,
  modalMode: ctrlModalMode,
  editingId: ctrlEditingId,
  onOpenCreate,
  onOpenEdit,
  onCloseModal,
}: Props) {
  const { t } = useOptionalI18n();
  const [localSearch, setLocalSearch] = useState("");
  const [localVis, setLocalVis] = useState<SectionVisibilityFilter>("ALL");
  const [localModal, setLocalModal] = useState<{ mode: "create" | "edit" | null; id?: string }>({ mode: null });

  const search = ctrlSearch ?? localSearch;
  const setSearch = onSearchChange ?? setLocalSearch;
  const visibility = ctrlVisibility ?? localVis;
  const setVisibility = onVisibilityChange ?? setLocalVis;

  const modalMode = ctrlModalMode !== undefined ? ctrlModalMode : localModal.mode;
  const editingId = ctrlModalMode !== undefined ? ctrlEditingId : localModal.id;
  const openCreate = onOpenCreate ?? (() => setLocalModal({ mode: "create" }));
  const openEdit = onOpenEdit ?? ((s: AdminSection) => setLocalModal({ mode: "edit", id: s.id ?? s.sectionKey }));
  const closeModal = onCloseModal ?? (() => setLocalModal({ mode: null }));

  const list = useMemo(() => [...sections].sort((a, b) => a.sortOrder - b.sortOrder), [sections]);
  const nextOrder = (list.at(-1)?.sortOrder ?? 0) + 1;

  const isFiltered = search.trim() !== "" || visibility !== "ALL";
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
      if (visibility === "VISIBLE" && !s.visible) return false;
      if (visibility === "HIDDEN" && s.visible) return false;
      if (!q) return true;
      const hay = [s.titleEn, s.titleKh ?? "", stripHtml(s.bodyHtmlEn), stripHtml(s.bodyHtmlKh)].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [list, search, visibility]);

  const targetEdit = useMemo(
    () => (modalMode === "edit" && editingId ? (list.find((s) => (s.id ?? s.sectionKey) === editingId) ?? null) : null),
    [list, modalMode, editingId],
  );
  const modalOpen = modalMode === "create" || (modalMode === "edit" && !!targetEdit);

  const [draft, setDraft] = useState<AdminSection>(() => blank(1));
  const [initialSnap, setInitialSnap] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [delTarget, setDelTarget] = useState<AdminSection | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const init = modalMode === "create" ? blank(nextOrder) : { ...targetEdit! };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setDraft(init);
    setInitialSnap(JSON.stringify(init));
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the form resets when the dialog opens or the edited row changes
  }, [modalOpen, modalMode, editingId]);

  const run = async (fn: () => Promise<ListChange<AdminSection>>, ok: string) => {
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
      await studioApi.reorderSections(
        toolId,
        next.map((s) => s.id as string),
      );
      return { type: "reorder", ids: next.map((s) => s.sectionKey) };
    }, t("admin.toolStudio.reordered"));
  };

  const submitModal = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (!draft.titleEn.trim()) {
      setFormError(t("admin.toolStudio.sections.titleRequired"));
      return;
    }
    const sortOrder = Math.max(1, Number.isFinite(draft.sortOrder) && draft.sortOrder > 0 ? Math.trunc(draft.sortOrder) : 1);
    setSaving(true);
    setFormError(null);
    try {
      const row = await studioApi.saveSection(toolId, {
        ...draft,
        sortOrder,
        sectionKey: draft.sectionKey.trim() || toKey(draft.titleEn),
      });
      await onChanged?.({ type: "save", row });
      showToast.success(t("admin.toolStudio.saved"));
      closeModal();
    } catch (err) {
      setFormError(errMsg(err, t("admin.toolStudio.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  const setField = <K extends keyof AdminSection>(k: K, v: AdminSection[K]) => setDraft((prev) => ({ ...prev, [k]: v }));

  const cardTitle = `${t("admin.toolStudio.sections.heading")} (${filtered.length}${isFiltered ? ` / ${list.length}` : ""})`;

  return (
    <AppCard className="rounded-2xl border-border/80" data-testid="guide-tab">
      <AppCardHeader className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <AppCardTitle>{cardTitle}</AppCardTitle>
          <p className="text-xs text-muted-foreground">{t("admin.toolStudio.sections.intro")}</p>
        </div>
        <AppButton className="h-[var(--control-md)] shrink-0" leftIcon={<Plus />} onClick={openCreate}>
          {t("admin.toolStudio.sections.add")}
        </AppButton>
      </AppCardHeader>

      <AppCardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <AppInput
              aria-label={t("admin.toolStudio.searchSections")}
              placeholder={t("admin.toolStudio.searchSections")}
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
              label={t("admin.toolStudio.visibilityFilter")}
              value={visibility}
              onValueChange={(v) => setVisibility(v as SectionVisibilityFilter)}
              options={[
                { value: "ALL", label: t("admin.toolStudio.filterAll") },
                { value: "VISIBLE", label: t("admin.toolStudio.visible") },
                { value: "HIDDEN", label: t("admin.toolStudio.hidden") },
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
                setVisibility("ALL");
              }}
            >
              <FilterX className="h-4 w-4" />
            </AppButton>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("admin.toolStudio.sections.empty")}
          </div>
        ) : (
          <div className="divide-y divide-border/70 rounded-xl border border-border/80">
            {filtered.map((s) => {
              const fullIndex = list.findIndex((x) => (x.id ?? x.sectionKey) === (s.id ?? s.sectionKey));
              return (
                <div key={s.id ?? s.sectionKey} className="flex flex-wrap items-start gap-3 p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <span className="font-mono text-xs text-muted-foreground">#{s.sortOrder}</span>
                      <span>{s.titleEn}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {t(`admin.toolStudio.sections.types.${s.sectionType}`)}
                      </span>
                      <span className={`text-xs font-medium ${s.visible ? "text-success" : "text-warning"}`}>
                        {s.visible ? t("admin.toolStudio.visible") : t("admin.toolStudio.hidden")}
                      </span>
                    </p>
                    {s.titleKh && (
                      <p lang="km" className="text-sm text-muted-foreground">
                        {s.titleKh}
                      </p>
                    )}
                    <p className="line-clamp-2 text-xs text-muted-foreground">{stripHtml(s.bodyHtmlEn)}</p>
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
                      aria-label={s.visible ? t("admin.toolStudio.hide") : t("admin.toolStudio.show")}
                      icon={s.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      tooltip={s.visible ? t("admin.toolStudio.hide") : t("admin.toolStudio.show")}
                      disabled={busy}
                      onClick={() =>
                        void run(
                          async () => ({ type: "save", row: await studioApi.saveSection(toolId, { ...s, visible: !s.visible }) }),
                          t("admin.toolStudio.saved"),
                        )
                      }
                    />
                    <ActionButton
                      aria-label={t("admin.toolStudio.edit")}
                      icon={<Pencil className="h-4 w-4" />}
                      tooltip={t("admin.toolStudio.edit")}
                      onClick={() => openEdit(s)}
                    />
                    <ActionButton
                      aria-label={t("admin.toolStudio.delete")}
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip={t("admin.toolStudio.delete")}
                      variant="destructive"
                      onClick={() => setDelTarget(s)}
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
        entityName={t("entities.section")}
        size="2xl"
        isSubmitting={saving}
        isDirty={JSON.stringify(draft) !== initialSnap}
        error={formError}
        onSubmit={submitModal}
        title={modalMode === "create" ? t("admin.toolStudio.sections.add") : t("admin.toolStudio.sections.edit")}
      >
        <div className="space-y-5">
          <FormSection title={modalMode === "create" ? t("admin.toolStudio.sections.add") : t("admin.toolStudio.sections.edit")}>
            <SelectInput
              id="s-visible"
              label={t("admin.toolStudio.sections.visible")}
              value={draft.visible ? "visible" : "hidden"}
              onChange={(v) => setField("visible", v === "visible")}
              disabled={saving}
              options={[
                { value: "visible", label: t("admin.toolStudio.visible") },
                { value: "hidden", label: t("admin.toolStudio.hidden") },
              ]}
            />
            <SelectInput
              id="s-type"
              label={t("admin.toolStudio.sections.type")}
              value={draft.sectionType}
              onChange={(v) => setField("sectionType", v)}
              disabled={saving}
              options={SECTION_TYPES.map((x) => ({ value: x, label: t(`admin.toolStudio.sections.types.${x}`) }))}
            />
            <TextInput
              id="s-title-en"
              label={t("admin.toolStudio.sections.titleEn")}
              value={draft.titleEn}
              onChange={(v) => setField("titleEn", v)}
              disabled={saving}
              required
            />
            <TextInput
              id="s-title-kh"
              label={t("admin.toolStudio.sections.titleKh")}
              lang="km"
              value={draft.titleKh ?? ""}
              onChange={(v) => setField("titleKh", v)}
              disabled={saving}
            />
            <TextInput
              id="s-sort"
              type="number"
              min={1}
              step={1}
              label={t("admin.toolStudio.sortOrder")}
              value={draft.sortOrder > 0 ? String(draft.sortOrder) : ""}
              onChange={(v) => setField("sortOrder", v === "" ? 0 : Math.max(1, parseInt(v, 10) || 1))}
              disabled={saving}
              className="sm:max-w-[220px] md:col-span-2"
            />
            <FieldShell label={t("admin.toolStudio.sections.bodyEn")} className="md:col-span-2">
              <RichTextEditor
                label={t("admin.toolStudio.sections.bodyEn")}
                value={draft.bodyHtmlEn ?? ""}
                onChange={(v) => setField("bodyHtmlEn", v)}
                disabled={saving}
                minHeight={180}
              />
            </FieldShell>
            <FieldShell label={t("admin.toolStudio.sections.bodyKh")} className="md:col-span-2">
              <RichTextEditor
                label={t("admin.toolStudio.sections.bodyKh")}
                value={draft.bodyHtmlKh ?? ""}
                onChange={(v) => setField("bodyHtmlKh", v)}
                disabled={saving}
                minHeight={180}
              />
            </FieldShell>
          </FormSection>
        </div>
      </EntityFormModal>

      <ConfirmModal
        isOpen={!!delTarget}
        onClose={() => setDelTarget(null)}
        variant="danger"
        title={t("admin.toolStudio.sections.deleteTitle")}
        description={t("admin.toolStudio.sections.deleteDesc")}
        itemName={delTarget?.titleEn}
        confirmLabel={t("admin.toolStudio.delete")}
        onConfirm={async () => {
          if (!delTarget?.id) return;
          await studioApi.deleteSection(toolId, delTarget.id);
          await onChanged?.({ type: "remove", id: delTarget.sectionKey });
          showToast.success(t("admin.toolStudio.deleted"));
          setDelTarget(null);
        }}
      />
    </AppCard>
  );
}
