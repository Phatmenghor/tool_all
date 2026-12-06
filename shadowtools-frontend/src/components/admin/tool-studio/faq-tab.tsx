"use client";

/* Admin Tool Studio: FAQs (EN / KH). */
import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { CheckInput, FieldShell, FormSection, TextInput } from "@/components/admin/entity-fields";
import { AppButton, AppCard, AppCardContent } from "@/components/custom";
import { ActionButton } from "@/components/button/action-button";
import { showToast } from "@/components/shared/common/show-toast";
import { RichTextEditor } from "@/components/shared/editor/rich-text-editor";
import { ConfirmModal } from "@/components/shared/modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { AdminFaq } from "@/models/catalog/catalog.model";
import { errMsg, moved, stripHtml, studioApi } from "./studio-common";

interface Props {
  toolId: string;
  faqs: AdminFaq[];
  onChanged?: () => Promise<void> | void;
}

const blank = (n: number): AdminFaq => ({ id: null, questionEn: "", questionKh: "", answerHtmlEn: "", answerHtmlKh: "", sortOrder: n, active: true });

export function FaqTab({ toolId, faqs, onChanged }: Props) {
  const { t } = useOptionalI18n();
  const [editing, setEditing] = useState<AdminFaq | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [delTarget, setDelTarget] = useState<AdminFaq | null>(null);
  const list = [...faqs].sort((a, b) => a.sortOrder - b.sortOrder);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); await onChanged?.(); showToast.success(ok); }
    catch (e) { showToast.error(errMsg(e, t("admin.toolStudio.saveFailed"))); }
    finally { setBusy(false); }
  };

  const move = (i: number, d: number) => {
    const next = moved(list, i, d);
    if (next === list) return;
    void run(() => studioApi.reorderFaqs(toolId, next.map((f) => f.id as string)), t("admin.toolStudio.reordered"));
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.questionEn.trim() || !stripHtml(editing.answerHtmlEn)) { showToast.error(t("admin.toolStudio.faqs.required")); return; }
    setSaving(true);
    try {
      await studioApi.saveFaq(toolId, editing);
      await onChanged?.();
      showToast.success(t("admin.toolStudio.saved"));
      setEditing(null);
    } catch (e) { showToast.error(errMsg(e, t("admin.toolStudio.saveFailed"))); }
    finally { setSaving(false); }
  };

  if (editing) {
    const set = <K extends keyof AdminFaq>(k: K, v: AdminFaq[K]) => setEditing({ ...editing, [k]: v });
    return (
      <AppCard className="rounded-2xl border-border/80 shadow-2xs" data-testid="faq-editor">
        <AppCardContent className="space-y-5 py-5">
          <FormSection title={editing.id ? t("admin.toolStudio.faqs.edit") : t("admin.toolStudio.faqs.add")}>
            <TextInput id="q-en" label={t("admin.toolStudio.faqs.questionEn")} value={editing.questionEn} onChange={(v) => set("questionEn", v)} required />
            <TextInput id="q-kh" label={t("admin.toolStudio.faqs.questionKh")} value={editing.questionKh ?? ""} onChange={(v) => set("questionKh", v)} />
            <FieldShell label={t("admin.toolStudio.faqs.answerEn")}>
              <RichTextEditor label={t("admin.toolStudio.faqs.answerEn")} value={editing.answerHtmlEn} onChange={(v) => set("answerHtmlEn", v)} minHeight={150} />
            </FieldShell>
            <FieldShell label={t("admin.toolStudio.faqs.answerKh")}>
              <RichTextEditor label={t("admin.toolStudio.faqs.answerKh")} value={editing.answerHtmlKh ?? ""} onChange={(v) => set("answerHtmlKh", v)} minHeight={150} />
            </FieldShell>
          </FormSection>
          <CheckInput label={t("admin.toolStudio.faqs.active")} checked={editing.active} onChange={(v) => set("active", v)} />
          <div className="flex justify-end gap-2">
            <AppButton className="h-10" variant="outline" onClick={() => setEditing(null)} disabled={saving}>{t("admin.toolStudio.cancel")}</AppButton>
            <AppButton className="h-10" onClick={() => void save()} loading={saving}>{t("admin.toolStudio.save")}</AppButton>
          </div>
        </AppCardContent>
      </AppCard>
    );
  }

  return (
    <div className="space-y-3" data-testid="faq-tab">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t("admin.toolStudio.faqs.intro")}</p>
        <AppButton className="h-10" leftIcon={<Plus />} onClick={() => setEditing(blank((list.at(-1)?.sortOrder ?? 0) + 1))}>{t("admin.toolStudio.faqs.add")}</AppButton>
      </div>
      {list.length === 0 && <AppCard className="rounded-2xl border-border/80 p-6 text-center text-sm text-muted-foreground shadow-2xs">{t("admin.toolStudio.faqs.empty")}</AppCard>}
      {list.map((f, i) => (
        <AppCard key={f.id ?? i} className="rounded-2xl border-border/80 shadow-2xs">
          <AppCardContent className="flex flex-wrap items-start gap-3 py-4">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {f.questionEn}
                <span className={`text-xs font-medium ${f.active ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                  {f.active ? t("admin.toolStudio.active") : t("admin.toolStudio.inactive")}
                </span>
              </p>
              {f.questionKh && <p lang="km" className="text-sm text-muted-foreground">{f.questionKh}</p>}
              <p className="line-clamp-2 text-xs text-muted-foreground">{stripHtml(f.answerHtmlEn)}</p>
            </div>
            <div className="flex items-center gap-2">
              <ActionButton aria-label={t("admin.toolStudio.moveUp")} icon={<ArrowUp className="h-4 w-4" />} tooltip={t("admin.toolStudio.moveUp")} disabled={busy || i === 0} onClick={() => move(i, -1)} />
              <ActionButton aria-label={t("admin.toolStudio.moveDown")} icon={<ArrowDown className="h-4 w-4" />} tooltip={t("admin.toolStudio.moveDown")} disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} />
              <ActionButton aria-label={f.active ? t("admin.toolStudio.deactivate") : t("admin.toolStudio.activate")} icon={f.active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                tooltip={f.active ? t("admin.toolStudio.deactivate") : t("admin.toolStudio.activate")} disabled={busy}
                onClick={() => void run(() => studioApi.saveFaq(toolId, { ...f, active: !f.active }), t("admin.toolStudio.saved"))} />
              <ActionButton aria-label={t("admin.toolStudio.edit")} icon={<Pencil className="h-4 w-4" />} tooltip={t("admin.toolStudio.edit")} onClick={() => setEditing({ ...f })} />
              <ActionButton aria-label={t("admin.toolStudio.delete")} icon={<Trash2 className="h-4 w-4" />} tooltip={t("admin.toolStudio.delete")} variant="destructive" onClick={() => setDelTarget(f)} />
            </div>
          </AppCardContent>
        </AppCard>
      ))}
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
          await onChanged?.();
          showToast.success(t("admin.toolStudio.deleted"));
          setDelTarget(null);
        }}
      />
    </div>
  );
}
