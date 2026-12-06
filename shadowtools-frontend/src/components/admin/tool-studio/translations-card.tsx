"use client";

/* All 7 EN + KH translation pairs for a tool (Name, Short description, Full description, Limitations, SEO title, SEO description, Keywords). */
import { FormSection } from "@/components/admin/entity-fields";
import { AppButton, AppCard, AppCardContent } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolTranslation } from "@/models/catalog/catalog.model";
import { Pair } from "./studio-common";

export type BilingualTranslationsDraft = { en: ToolTranslation; kh: ToolTranslation };
type TrField = "name" | "shortDescription" | "description" | "limitations" | "seoTitle" | "seoDescription" | "keywords";

interface Props {
  value: BilingualTranslationsDraft;
  onChange: (next: BilingualTranslationsDraft) => void;
  onSave?: () => void;
  saving?: boolean;
}

export function BilingualTextsCard({ value, onChange, onSave, saving = false }: Props) {
  const { t } = useOptionalI18n();
  const setField = (locale: "en" | "kh", key: TrField, nextVal: string) => onChange({ ...value, [locale]: { ...value[locale], [key]: nextVal } });
  const pair = (id: string, key: TrField, label: string, area = false, rows = 2) => (
    <Pair id={id} area={area} rows={rows} label={label} en={value.en[key]} kh={value.kh[key]} onEn={(v) => setField("en", key, v)} onKh={(v) => setField("kh", key, v)} />
  );

  return (
    <AppCard className="rounded-2xl border-border/80 shadow-2xs" data-testid="bilingual-texts-card">
      <AppCardContent className="space-y-5 py-5">
        <FormSection title={t("admin.toolStudio.text.seoTitle")}>
          {pair("tr-name", "name", t("admin.toolStudio.text.name"))}
          {pair("tr-short", "shortDescription", t("admin.toolStudio.text.shortDescription"), true)}
          {pair("tr-desc", "description", t("admin.toolStudio.text.description"), true, 3)}
          {pair("tr-lim", "limitations", t("admin.toolStudio.text.limitations"), true)}
          {pair("tr-seot", "seoTitle", t("admin.toolStudio.text.seoTitleField"))}
          {pair("tr-seod", "seoDescription", t("admin.toolStudio.text.seoDescription"), true)}
          {pair("tr-kw", "keywords", t("admin.toolStudio.text.keywords"))}
        </FormSection>
        {onSave && (
          <div className="flex justify-end">
            <AppButton className="h-10" onClick={onSave} loading={saving}>{t("admin.toolStudio.save")}</AppButton>
          </div>
        )}
      </AppCardContent>
    </AppCard>
  );
}
