"use client";

/* Admin Tool Studio: Header (EN + KH name & short description) + basic catalog info (catalog / slug / status). */
import { useEffect, useState } from "react";
import { FormSection, SelectInput, TextInput, slugify } from "@/components/admin/entity-fields";
import { AppButton, AppCard, AppCardContent } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { CatalogSummary, ToolTranslation } from "@/features/catalogs/catalogs.model";
import { Pair, TOOL_STATUSES, errMsg, studioApi } from "./studio-common";

export interface ToolHeaderGeneral {
  catalogId: string;
  slug: string;
  status: string;
}

interface Props {
  toolId: string;
  translations: Record<string, ToolTranslation>;
  onChanged: () => Promise<void> | void;
  general?: ToolHeaderGeneral;
  catalogs?: CatalogSummary[];
  onSaveGeneral?: (next: ToolHeaderGeneral) => Promise<void>;
}

const normTr = (x?: ToolTranslation): ToolTranslation => ({
  name: x?.name ?? "",
  shortDescription: x?.shortDescription ?? "",
  seoTitle: x?.seoTitle ?? "",
  seoDescription: x?.seoDescription ?? "",
});

export function TextTab({ toolId, translations, onChanged, general, catalogs = [], onSaveGeneral }: Props) {
  const { t } = useOptionalI18n();
  const [tr, setTr] = useState<{ en: ToolTranslation; kh: ToolTranslation }>({
    en: normTr(translations.en),
    kh: normTr(translations.kh),
  });
  const [gen, setGen] = useState<ToolHeaderGeneral | null>(general ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setTr({ en: normTr(translations.en), kh: normTr(translations.kh) });
  }, [translations]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setGen(general ?? null);
  }, [general]);

  const setField = (locale: "en" | "kh", key: "name" | "shortDescription" | "seoTitle" | "seoDescription", v: string) => {
    setTr((p) => ({ ...p, [locale]: { ...p[locale], [key]: v } }));
  };

  const generalChanged = !!(
    gen &&
    general &&
    (gen.catalogId !== general.catalogId || gen.slug.trim() !== general.slug || gen.status !== general.status)
  );

  const save = async () => {
    if (!tr.en.name?.trim()) {
      showToast.error(t("admin.toolStudio.text.nameRequired"));
      return;
    }
    if (generalChanged && gen) {
      if (!gen.catalogId || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(gen.slug.trim())) {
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
    <AppCard className="shadow-2xs rounded-2xl border-border/80" data-testid="text-tab">
      <AppCardContent className="space-y-6 py-5">
        <FormSection title={t("admin.toolStudio.text.headerTitle")}>
          <Pair
            id="tr-name"
            label={t("admin.toolStudio.text.name")}
            en={tr.en.name}
            kh={tr.kh.name}
            onEn={(v) => setField("en", "name", v)}
            onKh={(v) => setField("kh", "name", v)}
          />
          <Pair
            id="tr-short"
            area
            label={t("admin.toolStudio.text.shortDescription")}
            en={tr.en.shortDescription}
            kh={tr.kh.shortDescription}
            onEn={(v) => setField("en", "shortDescription", v)}
            onKh={(v) => setField("kh", "shortDescription", v)}
          />
        </FormSection>

        <FormSection title={t("admin.toolStudio.text.seoTitleSection")}>
          <Pair
            id="tr-seo-title"
            label={t("admin.toolStudio.text.seoTitle")}
            en={tr.en.seoTitle}
            kh={tr.kh.seoTitle}
            onEn={(v) => setField("en", "seoTitle", v)}
            onKh={(v) => setField("kh", "seoTitle", v)}
          />
          <Pair
            id="tr-seo-desc"
            area
            label={t("admin.toolStudio.text.seoDescription")}
            en={tr.en.seoDescription}
            kh={tr.kh.seoDescription}
            onEn={(v) => setField("en", "seoDescription", v)}
            onKh={(v) => setField("kh", "seoDescription", v)}
          />
        </FormSection>

        {gen && onSaveGeneral && (
          <FormSection title={t("admin.toolStudio.general.title")}>
            <SelectInput
              id="gen-cat"
              label={t("admin.toolStudio.general.catalog")}
              value={gen.catalogId}
              onChange={(v) => setGen({ ...gen, catalogId: v })}
              options={catalogs.map((c) => ({ value: c.id, label: c.name }))}
              placeholder={t("admin.toolStudio.general.selectCatalog")}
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
          <AppButton onClick={() => void save()} loading={saving}>
            {t("admin.toolStudio.save")}
          </AppButton>
        </div>
      </AppCardContent>
    </AppCard>
  );
}
