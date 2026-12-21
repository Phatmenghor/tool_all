"use client";

/* Admin Tool Studio: Header (EN + KH name & short description) + basic catalog info (category / slug / status). */
import { useEffect, useState } from "react";
import { FormSection, SelectInput, TextInput, slugify } from "@/components/admin/entity-fields";
import { AppButton, AppCard, AppCardContent } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { CategorySummary, ToolTranslation } from "@/models/catalog/catalog.model";
import { Pair, TOOL_STATUSES, errMsg, studioApi } from "./studio-common";

export interface ToolHeaderGeneral {
  categoryId: string;
  slug: string;
  status: string;
}

interface Props {
  toolId: string;
  translations: Record<string, ToolTranslation>;
  onChanged: () => Promise<void> | void;
  general?: ToolHeaderGeneral;
  categories?: CategorySummary[];
  onSaveGeneral?: (next: ToolHeaderGeneral) => Promise<void>;
}

const normTr = (x?: ToolTranslation): ToolTranslation => ({
  name: x?.name ?? "",
  shortDescription: x?.shortDescription ?? "",
  seoTitle: x?.seoTitle ?? "",
  seoDescription: x?.seoDescription ?? "",
});

export function TextTab({ toolId, translations, onChanged, general, categories = [], onSaveGeneral }: Props) {
  const { t } = useOptionalI18n();
  const [tr, setTr] = useState<{ en: ToolTranslation; kh: ToolTranslation }>({
    en: normTr(translations.en),
    kh: normTr(translations.kh),
  });
  const [gen, setGen] = useState<ToolHeaderGeneral | null>(general ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTr({ en: normTr(translations.en), kh: normTr(translations.kh) });
  }, [translations]);

  useEffect(() => {
    setGen(general ?? null);
  }, [general]);

  const setField = (locale: "en" | "kh", key: "name" | "shortDescription" | "seoTitle" | "seoDescription", v: string) => {
    setTr((p) => ({ ...p, [locale]: { ...p[locale], [key]: v } }));
  };

  const generalChanged = !!(
    gen &&
    general &&
    (gen.categoryId !== general.categoryId || gen.slug.trim() !== general.slug || gen.status !== general.status)
  );

  const save = async () => {
    if (!tr.en.name?.trim()) {
      showToast.error(t("admin.toolStudio.text.nameRequired"));
      return;
    }
    if (generalChanged && gen) {
      if (!gen.categoryId || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(gen.slug.trim())) {
        showToast.error(t("admin.toolStudio.general.validation"));
        return;
      }
    }
    setSaving(true);
    try {
      await studioApi.saveTranslations(toolId, tr);
      if (generalChanged && gen && onSaveGeneral) {
        await onSaveGeneral({ ...gen, slug: gen.slug.trim() });
      } else {
        await onChanged();
      }
      showToast.success(t("admin.toolStudio.saved"));
    } catch (e) {
      showToast.error(errMsg(e, t("admin.toolStudio.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppCard className="rounded-2xl border-border/80 shadow-2xs" data-testid="text-tab">
      <AppCardContent className="space-y-6 py-5">
        <FormSection title={t("admin.toolStudio.text.headerTitle")}>
          <Pair id="tr-name" label={t("admin.toolStudio.text.name")} en={tr.en.name} kh={tr.kh.name} onEn={(v) => setField("en", "name", v)} onKh={(v) => setField("kh", "name", v)} />
          <Pair id="tr-short" area label={t("admin.toolStudio.text.shortDescription")} en={tr.en.shortDescription} kh={tr.kh.shortDescription} onEn={(v) => setField("en", "shortDescription", v)} onKh={(v) => setField("kh", "shortDescription", v)} />
        </FormSection>

        <FormSection title={t("admin.toolStudio.text.seoTitleSection")}>
          <Pair id="tr-seo-title" label={t("admin.toolStudio.text.seoTitle")} en={tr.en.seoTitle} kh={tr.kh.seoTitle} onEn={(v) => setField("en", "seoTitle", v)} onKh={(v) => setField("kh", "seoTitle", v)} />
          <Pair id="tr-seo-desc" area label={t("admin.toolStudio.text.seoDescription")} en={tr.en.seoDescription} kh={tr.kh.seoDescription} onEn={(v) => setField("en", "seoDescription", v)} onKh={(v) => setField("kh", "seoDescription", v)} />
        </FormSection>

        {gen && onSaveGeneral && (
          <FormSection title={t("admin.toolStudio.general.title")}>
            <SelectInput
              id="gen-cat"
              label={t("admin.toolStudio.general.category")}
              value={gen.categoryId}
              onChange={(v) => setGen({ ...gen, categoryId: v })}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              placeholder={t("admin.toolStudio.general.selectCategory")}
            />
            <TextInput
              id="gen-slug"
              label={t("admin.toolStudio.general.slug")}
              value={gen.slug}
              placeholder={t("admin.toolStudio.general.slugPlaceholder")}
              onChange={(v) => setGen({ ...gen, slug: slugify(v) })}
            />
            <SelectInput
              id="gen-status"
              label={t("admin.toolStudio.general.status")}
              value={gen.status}
              onChange={(v) => setGen({ ...gen, status: v })}
              options={TOOL_STATUSES.map((s) => ({ value: s, label: s }))}
            />
          </FormSection>
        )}

        <div className="flex justify-end">
          <AppButton onClick={() => void save()} loading={saving}>{t("admin.toolStudio.save")}</AppButton>
        </div>
      </AppCardContent>
    </AppCard>
  );
}
