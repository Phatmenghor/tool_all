"use client";

/* General, engine and publishing settings for a tool (Full Edit page, "General, Text & Definition" tab). */
import { CheckInput, FormSection, SelectInput, TextInput, slugify } from "@/components/admin/entity-fields";
import { AppButton, AppCard, AppCardContent } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { CategorySummary } from "@/models/catalog/catalog.model";
import { TOOL_STATUSES, TOOL_STRATEGIES } from "./studio-common";

export interface GeneralDraft {
  name: string;
  slug: string;
  categoryId: string;
  status: string;
  strategy: string;
  engineCode: string;
  versionLabel: string;
  published: boolean;
  enabled: boolean;
  active: boolean;
}

interface Props {
  value: GeneralDraft;
  onChange: (next: GeneralDraft) => void;
  categories: CategorySummary[];
  onSave?: () => void;
  saving?: boolean;
}

export function GeneralSettingsCard({ value, onChange, categories, onSave, saving = false }: Props) {
  const { t } = useOptionalI18n();
  const set = <K extends keyof GeneralDraft>(k: K, v: GeneralDraft[K]) => onChange({ ...value, [k]: v });

  return (
    <AppCard className="rounded-2xl border-border/80 shadow-2xs" data-testid="general-settings-card">
      <AppCardContent className="space-y-5 py-5">
        <FormSection title={t("admin.toolStudio.general.title")}>
          <TextInput id="gen-name" label={t("admin.toolStudio.general.name")} value={value.name} onChange={(v) => set("name", v)} required />
          <TextInput id="gen-slug" label={t("admin.toolStudio.general.slug")} value={value.slug} placeholder={t("admin.toolStudio.general.slugPlaceholder")} onChange={(v) => set("slug", slugify(v))} required />
          <SelectInput id="gen-cat" label={t("admin.toolStudio.general.category")} value={value.categoryId} placeholder={t("admin.toolStudio.general.selectCategory")} onChange={(v) => set("categoryId", v)}
            options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          <SelectInput id="gen-status" label={t("admin.toolStudio.general.status")} value={value.status} onChange={(v) => set("status", v)} options={TOOL_STATUSES.map((s) => ({ value: s, label: s }))} />
          <SelectInput id="gen-strategy" label={t("admin.toolStudio.general.strategy")} value={value.strategy} onChange={(v) => set("strategy", v)} options={TOOL_STRATEGIES.map((s) => ({ value: s, label: s }))} />
          <TextInput id="gen-engine" label={t("admin.toolStudio.general.engineCode")} value={value.engineCode} placeholder={t("admin.toolStudio.general.enginePlaceholder")} onChange={(v) => set("engineCode", v)} />
          <TextInput id="gen-version" label={t("admin.toolStudio.general.version")} value={value.versionLabel} onChange={(v) => set("versionLabel", v)} />
        </FormSection>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <CheckInput label={t("admin.toolStudio.general.published")} checked={value.published} onChange={(v) => set("published", v)} />
          <CheckInput label={t("admin.toolStudio.general.enabled")} checked={value.enabled} onChange={(v) => set("enabled", v)} />
          <CheckInput label={t("admin.toolStudio.general.active")} checked={value.active} onChange={(v) => set("active", v)} />
        </div>
        {onSave && (
          <div className="flex justify-end">
            <AppButton className="h-10" onClick={onSave} loading={saving}>{t("admin.toolStudio.general.save")}</AppButton>
          </div>
        )}
      </AppCardContent>
    </AppCard>
  );
}
