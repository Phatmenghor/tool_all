"use client";

/* Admin Tool Studio: Header (EN + KH name & short description) + placement (subcategory / group / links), slug and status. */
import { useEffect, useState } from "react";
import { FormSection, SelectInput, TextInput, slugify } from "@/components/admin/entity-fields";
import { AppButton, AppCard, AppCardContent } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ToolLinksPanel } from "@/features/categories/tooladmin/components/tool-links-panel";
import { subcategoryOptions } from "@/features/categories/admin/store/models/tree";
import type { CategoryNode, CategorySummary, ToolTranslation } from "@/features/categories/categories.model";
import { Pair, TOOL_STATUSES, errMsg, studioApi } from "./studio-common";

export interface ToolHeaderGeneral {
  subcategoryId: string;
  /** Empty = no group. */
  groupId: string;
  slug: string;
  status: string;
}

interface Props {
  toolId: string;
  translations: Record<string, ToolTranslation>;
  onChanged: () => Promise<void> | void;
  general?: ToolHeaderGeneral;
  /** Admin category tree (placement pickers). */
  tree?: CategoryNode[];
  /** Nodes the tool is linked into. */
  links?: CategorySummary[];
  onSaveGeneral?: (next: ToolHeaderGeneral) => Promise<void>;
}

/** Select value standing for "no group" (the select cannot hold an empty value). */
const NO_GROUP = "__none__";

const normTr = (x?: ToolTranslation): ToolTranslation => ({
  name: x?.name ?? "",
  shortDescription: x?.shortDescription ?? "",
  seoTitle: x?.seoTitle ?? "",
  seoDescription: x?.seoDescription ?? "",
});

export function TextTab({ toolId, translations, onChanged, general, tree = [], links = [], onSaveGeneral }: Props) {
  const { t } = useOptionalI18n();
  const [tr, setTr] = useState<{ en: ToolTranslation; kh: ToolTranslation }>({
    en: normTr(translations.en),
    kh: normTr(translations.kh),
  });
  const [gen, setGen] = useState<ToolHeaderGeneral | null>(general ?? null);
  const [saving, setSaving] = useState(false);
  const [linked, setLinked] = useState<CategorySummary[]>(links);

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

  const subOptions = subcategoryOptions(tree).map(({ value, label }) => ({ value, label }));
  const groupOptions = (subcategoryOptions(tree).find((o) => o.value === gen?.subcategoryId)?.node.children ?? []).map((g) => ({
    value: g.id,
    label: g.name,
  }));
  const generalChanged = !!(
    gen &&
    general &&
    (gen.subcategoryId !== general.subcategoryId ||
      gen.groupId !== general.groupId ||
      gen.slug.trim() !== general.slug ||
      gen.status !== general.status)
  );

  const save = async () => {
    if (!tr.en.name?.trim()) {
      showToast.error(t("admin.toolStudio.text.nameRequired"));
      return;
    }
    if (generalChanged && gen) {
      if (!gen.subcategoryId || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(gen.slug.trim())) {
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
              id="gen-sub"
              label={t("admin.toolStudio.general.subcategory")}
              required
              value={gen.subcategoryId}
              onChange={(v) => setGen({ ...gen, subcategoryId: v, groupId: "" })}
              options={subOptions}
              placeholder={t("admin.toolStudio.general.selectSubcategory")}
            />
            <SelectInput
              id="gen-group"
              label={t("admin.toolStudio.general.group")}
              value={gen.groupId || NO_GROUP}
              onChange={(v) => setGen({ ...gen, groupId: v === NO_GROUP ? "" : v })}
              options={[{ value: NO_GROUP, label: t("admin.toolStudio.general.noGroup") }, ...groupOptions]}
              disabled={groupOptions.length === 0}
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
            <ToolLinksPanel toolId={toolId} primaryId={gen.subcategoryId} tree={tree} links={linked} onChanged={setLinked} />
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
