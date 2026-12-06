"use client";

/* Admin Tool Studio: Guide & Content (EN / KH). Sections come straight from the database; every change is saved through the admin API. */
import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { CheckInput, FieldShell, FormSection, SelectInput, TextInput } from "@/components/admin/entity-fields";
import { AppButton, AppCard, AppCardContent, AppInput } from "@/components/custom";
import { ActionButton } from "@/components/button/action-button";
import { showToast } from "@/components/shared/common/show-toast";
import { RichTextEditor } from "@/components/shared/editor/rich-text-editor";
import { ConfirmModal } from "@/components/shared/modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { AdminSection } from "@/models/catalog/catalog.model";
import { SECTION_TYPES, errMsg, moved, stripHtml, studioApi, toKey } from "./studio-common";

interface Props {
  toolId: string;
  sections: AdminSection[];
  onChanged?: () => Promise<void> | void;
}

const blank = (n: number): AdminSection => ({ id: null, sectionKey: "", sectionType: "HTML", titleEn: "", titleKh: "", subtitleEn: "", subtitleKh: "", bodyHtmlEn: "", bodyHtmlKh: "", sortOrder: n, visible: true });

export function GuideTab({ toolId, sections, onChanged }: Props) {
  const { t } = useOptionalI18n();
  const [editing, setEditing] = useState<AdminSection | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [delTarget, setDelTarget] = useState<AdminSection | null>(null);
  const list = [...sections].sort((a, b) => a.sortOrder - b.sortOrder);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); await onChanged?.(); showToast.success(ok); }
    catch (e) { showToast.error(errMsg(e, t("admin.toolStudio.saveFailed"))); }
    finally { setBusy(false); }
  };

  const move = (i: number, d: number) => {
    const next = moved(list, i, d);
    if (next === list) return;
    void run(() => studioApi.reorderSections(toolId, next.map((s) => s.id as string)), t("admin.toolStudio.reordered"));
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.titleEn.trim()) { showToast.error(t("admin.toolStudio.sections.titleRequired")); return; }
    setSaving(true);
    try {
      await studioApi.saveSection(toolId, { ...editing, sectionKey: editing.sectionKey.trim() || toKey(editing.titleEn) });
      await onChanged?.();
      showToast.success(t("admin.toolStudio.saved"));
      setEditing(null);
    } catch (e) { showToast.error(errMsg(e, t("admin.toolStudio.saveFailed"))); }
    finally { setSaving(false); }
  };

  if (editing) {
    const set = <K extends keyof AdminSection>(k: K, v: AdminSection[K]) => setEditing({ ...editing, [k]: v });
    return (
      <AppCard className="rounded-2xl border-border/80 shadow-2xs" data-testid="section-editor">
        <AppCardContent className="space-y-5 py-5">
          <FormSection title={editing.id ? t("admin.toolStudio.sections.edit") : t("admin.toolStudio.sections.add")}>
            <TextInput id="s-title-en" label={t("admin.toolStudio.sections.titleEn")} value={editing.titleEn} onChange={(v) => set("titleEn", v)} required />
            <TextInput id="s-title-kh" label={t("admin.toolStudio.sections.titleKh")} value={editing.titleKh ?? ""} onChange={(v) => set("titleKh", v)} />
            <TextInput id="s-sub-en" label={t("admin.toolStudio.sections.subtitleEn")} value={editing.subtitleEn ?? ""} onChange={(v) => set("subtitleEn", v)} />
            <TextInput id="s-sub-kh" label={t("admin.toolStudio.sections.subtitleKh")} value={editing.subtitleKh ?? ""} onChange={(v) => set("subtitleKh", v)} />
            <FieldShell id="s-key" label={t("admin.toolStudio.sections.key")} hint={<p className="text-xs text-muted-foreground">{t("admin.toolStudio.sections.keyHelp")}</p>}>
              <AppInput id="s-key" className="h-10" value={editing.sectionKey} placeholder={toKey(editing.titleEn)} disabled={!!editing.id} onChange={(e) => set("sectionKey", e.target.value)} />
            </FieldShell>
            <SelectInput id="s-type" label={t("admin.toolStudio.sections.type")} value={editing.sectionType} onChange={(v) => set("sectionType", v)}
              options={SECTION_TYPES.map((x) => ({ value: x, label: t(`admin.toolStudio.sections.types.${x}`) }))} />
            <FieldShell label={t("admin.toolStudio.sections.bodyEn")}>
              <RichTextEditor label={t("admin.toolStudio.sections.bodyEn")} value={editing.bodyHtmlEn ?? ""} onChange={(v) => set("bodyHtmlEn", v)} minHeight={200} />
            </FieldShell>
            <FieldShell label={t("admin.toolStudio.sections.bodyKh")}>
              <RichTextEditor label={t("admin.toolStudio.sections.bodyKh")} value={editing.bodyHtmlKh ?? ""} onChange={(v) => set("bodyHtmlKh", v)} minHeight={200} />
            </FieldShell>
          </FormSection>
          <CheckInput label={t("admin.toolStudio.sections.visible")} checked={editing.visible} onChange={(v) => set("visible", v)} />
          <div className="flex justify-end gap-2">
            <AppButton className="h-10" variant="outline" onClick={() => setEditing(null)} disabled={saving}>{t("admin.toolStudio.cancel")}</AppButton>
            <AppButton className="h-10" onClick={() => void save()} loading={saving}>{t("admin.toolStudio.save")}</AppButton>
          </div>
        </AppCardContent>
      </AppCard>
    );
  }

  return (
    <div className="space-y-3" data-testid="guide-tab">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t("admin.toolStudio.sections.intro")}</p>
        <AppButton className="h-10" leftIcon={<Plus />} onClick={() => setEditing(blank((list.at(-1)?.sortOrder ?? 0) + 1))}>{t("admin.toolStudio.sections.add")}</AppButton>
      </div>
      {list.length === 0 && <AppCard className="rounded-2xl border-border/80 p-6 text-center text-sm text-muted-foreground shadow-2xs">{t("admin.toolStudio.sections.empty")}</AppCard>}
      {list.map((s, i) => (
        <AppCard key={s.id ?? s.sectionKey} className="rounded-2xl border-border/80 shadow-2xs">
          <AppCardContent className="flex flex-wrap items-start gap-3 py-4">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {s.titleEn}
                <span className="text-xs font-normal text-muted-foreground">{s.sectionKey} · {s.sectionType}</span>
                <span className={`text-xs font-medium ${s.visible ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                  {s.visible ? t("admin.toolStudio.visible") : t("admin.toolStudio.hidden")}
                </span>
              </p>
              {s.titleKh && <p lang="km" className="text-sm text-muted-foreground">{s.titleKh}</p>}
              <p className="line-clamp-2 text-xs text-muted-foreground">{stripHtml(s.bodyHtmlEn)}</p>
            </div>
            <div className="flex items-center gap-2">
              <ActionButton aria-label={t("admin.toolStudio.moveUp")} icon={<ArrowUp className="h-4 w-4" />} tooltip={t("admin.toolStudio.moveUp")} disabled={busy || i === 0} onClick={() => move(i, -1)} />
              <ActionButton aria-label={t("admin.toolStudio.moveDown")} icon={<ArrowDown className="h-4 w-4" />} tooltip={t("admin.toolStudio.moveDown")} disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} />
              <ActionButton aria-label={s.visible ? t("admin.toolStudio.hide") : t("admin.toolStudio.show")} icon={s.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                tooltip={s.visible ? t("admin.toolStudio.hide") : t("admin.toolStudio.show")} disabled={busy}
                onClick={() => void run(() => studioApi.saveSection(toolId, { ...s, visible: !s.visible }), t("admin.toolStudio.saved"))} />
              <ActionButton aria-label={t("admin.toolStudio.edit")} icon={<Pencil className="h-4 w-4" />} tooltip={t("admin.toolStudio.edit")} onClick={() => setEditing({ ...s })} />
              <ActionButton aria-label={t("admin.toolStudio.delete")} icon={<Trash2 className="h-4 w-4" />} tooltip={t("admin.toolStudio.delete")} variant="destructive" onClick={() => setDelTarget(s)} />
            </div>
          </AppCardContent>
        </AppCard>
      ))}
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
          await onChanged?.();
          showToast.success(t("admin.toolStudio.deleted"));
          setDelTarget(null);
        }}
      />
    </div>
  );
}
