/* Create / edit a category, subcategory or group: slug, icon, status and English / Khmer texts. */
"use client";

import { useEffect, useState } from "react";
import { FormSection, SelectInput, slugify, TextArea, TextInput } from "@/components/admin/entity-fields";
import { AppTabs } from "@/components/custom/app-tabs";
import { CategoryIcon, CATEGORY_ICON_NAMES } from "@/components/site/category-icon";
import { showToast } from "@/components/shared/common/show-toast";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { fetchAdminCategory } from "../services/categories-admin.service";
import type { CategoryPayload, CategoryTranslation } from "../store/models/category-payload";
import type { CategoryStatus, CategorySummary } from "@/features/categories";

const STATUS = (["ACTIVE", "PLANNED", "DISABLED"] as const).map((s) => ({ value: s, label: s }));
const EMPTY_TR: CategoryTranslation = { name: "", description: "", seoTitle: "", seoDescription: "", introContent: "" };

interface FormState {
  /** Chosen parent (only when the parent is picked in the form). */
  parentId: string;
  slug: string;
  icon: string;
  status: CategoryStatus;
  en: CategoryTranslation;
  kh: CategoryTranslation;
}

const EMPTY: FormState = { parentId: "", slug: "", icon: "Wrench", status: "ACTIVE", en: EMPTY_TR, kh: EMPTY_TR };

export interface CategoryFormModalProps {
  open: boolean;
  /** The node being edited; null = create. */
  node: CategorySummary | null;
  /** Parent of the node to create (null = a new top-level category). */
  parent: CategorySummary | null;
  /** When set and there is no fixed parent, a new node picks its parent from these. */
  parentOptions?: CategorySummary[];
  defaultParentId?: string;
  onClose: () => void;
  onSave: (id: string | null, payload: CategoryPayload) => Promise<void>;
}

const levelKey = (level: number) => (level === 0 ? "category" : level === 1 ? "subcategory" : "group");

/** Modal form shared by the three levels; the title and labels follow the level. */
export function CategoryFormModal({ open, node, parent, parentOptions, defaultParentId = "", onClose, onSave }: CategoryFormModalProps) {
  const { t } = useOptionalI18n();
  const isCreate = !node;
  const pickParent = isCreate && !parent && !!parentOptions;
  const level = node ? node.level : parent ? parent.level + 1 : pickParent ? 1 : 0;
  const [form, setForm] = useState<FormState>(EMPTY);
  const [initial, setInitial] = useState(JSON.stringify(EMPTY));
  const [lang, setLang] = useState<"en" | "kh">("en");
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const base: FormState = node
      ? {
          parentId: "",
          slug: node.slug,
          icon: node.icon ?? "Wrench",
          status: node.status,
          en: {
            name: node.name,
            description: node.description ?? "",
            seoTitle: node.seoTitle ?? "",
            seoDescription: node.seoDescription ?? "",
            introContent: node.introContent ?? "",
          },
          kh: EMPTY_TR,
        }
      : { ...EMPTY, parentId: defaultParentId };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the form whenever the dialog opens for another node
    setForm(base);
    setInitial(JSON.stringify(base));
    setLang("en");
    setSlugTouched(false);
    setError(null);
    if (node) {
      // the stored translations (both languages) come from the "get" call
      fetchAdminCategory(node.id)
        .then((d) => {
          if (!live) return;
          const next = { ...base, en: { ...base.en, ...d.translations?.en }, kh: { ...EMPTY_TR, ...d.translations?.kh } };
          setForm(next);
          setInitial(JSON.stringify(next));
        })
        .catch((e) => live && setError(getErrorMessage(e, t("admin.categories.loadFailed"))));
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the dialog opens or the node changes
  }, [open, node]);

  const setTr = (key: keyof CategoryTranslation) => (v: string) =>
    setForm((f) => ({
      ...f,
      [lang]: { ...f[lang], [key]: v },
      ...(key === "name" && lang === "en" && isCreate && !slugTouched ? { slug: slugify(v) } : {}),
    }));

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (pickParent && !form.parentId) return setError(t("admin.categories.parentRequired"));
    if (form.en.name.trim().length < 2) return setError(t("admin.categories.nameMin"));
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug.trim())) return setError(t("admin.categories.slugInvalid"));
    setBusy(true);
    setError(null);
    try {
      await onSave(node?.id ?? null, {
        parentId: node ? undefined : (parent?.id ?? (form.parentId || null)),
        name: form.en.name.trim(),
        slug: form.slug.trim(),
        icon: form.icon,
        status: form.status,
        description: form.en.description,
        seoTitle: form.en.seoTitle,
        seoDescription: form.en.seoDescription,
        introContent: form.en.introContent,
        translations: { en: form.en, kh: form.kh },
      });
      showToast.success(t(isCreate ? "admin.categories.created" : "admin.categories.updated", { name: form.en.name }));
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, t("admin.categories.saveFailed")));
    } finally {
      setBusy(false);
    }
  };

  const tr = form[lang];
  return (
    <EntityFormModal
      isOpen={open}
      onClose={onClose}
      isCreate={isCreate}
      entityName={t(`entities.${levelKey(level)}`)}
      isSubmitting={busy}
      isDirty={JSON.stringify(form) !== initial}
      error={error}
      onSubmit={submit}
      size="2xl"
    >
      <div className="space-y-6">
        {parent && <p className="text-sm text-muted-foreground">{t("admin.categories.insideOf", { name: parent.name })}</p>}
        <FormSection title={t("admin.categories.general")}>
          {pickParent && (
            <SelectInput
              id="cat-parent"
              label={t("admin.categories.parent")}
              required
              value={form.parentId}
              placeholder={t("admin.categories.pickParent")}
              options={parentOptions.map((c) => ({ value: c.id, label: c.name }))}
              disabled={busy}
              onChange={(v) => setForm((f) => ({ ...f, parentId: v }))}
              className="md:col-span-2"
            />
          )}
          <TextInput
            id="cat-slug"
            label={t("admin.common.slug")}
            required
            value={form.slug}
            disabled={busy}
            placeholder={t("admin.categories.slugPlaceholder")}
            onChange={(v) => {
              setSlugTouched(true);
              setForm((f) => ({ ...f, slug: slugify(v) }));
            }}
          />
          <SelectInput
            id="cat-status"
            label={t("admin.common.status")}
            value={form.status}
            options={STATUS}
            disabled={busy}
            onChange={(v) => setForm((f) => ({ ...f, status: v as CategoryStatus }))}
          />
          <SelectInput
            id="cat-icon"
            label={t("admin.common.icon")}
            value={form.icon}
            disabled={busy}
            options={CATEGORY_ICON_NAMES.map((n) => ({ value: n, label: n }))}
            onChange={(v) => setForm((f) => ({ ...f, icon: v }))}
          />
          <div className="flex items-end gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
              <CategoryIcon name={form.icon} className="h-5 w-5" />
            </span>
          </div>
        </FormSection>

        <FormSection
          title={t("admin.categories.texts")}
          aside={
            <AppTabs
              look="pill"
              aria-label={t("admin.categories.texts")}
              items={[
                { value: "en", label: "English" },
                { value: "kh", label: "ខ្មែរ" },
              ]}
              value={lang}
              onValueChange={setLang}
            />
          }
        >
          <TextInput
            id="cat-name"
            label={t("admin.common.name")}
            required={lang === "en"}
            value={tr.name}
            onChange={setTr("name")}
            disabled={busy}
            lang={lang === "kh" ? "km" : "en"}
          />
          <TextArea
            id="cat-desc"
            label={t("admin.common.description")}
            value={tr.description}
            onChange={setTr("description")}
            disabled={busy}
            className="md:col-span-2"
          />
          <TextInput
            id="cat-seo"
            label={t("admin.categories.seoTitle")}
            value={tr.seoTitle}
            onChange={setTr("seoTitle")}
            disabled={busy}
            className="md:col-span-2"
          />
          <TextArea
            id="cat-seod"
            label={t("admin.categories.seoDescription")}
            value={tr.seoDescription}
            onChange={setTr("seoDescription")}
            disabled={busy}
            max={400}
            className="md:col-span-2"
          />
          <TextArea
            id="cat-intro"
            label={t("admin.categories.intro")}
            value={tr.introContent}
            onChange={setTr("introContent")}
            disabled={busy}
            rows={5}
            max={4000}
            className="md:col-span-2"
          />
        </FormSection>
      </div>
    </EntityFormModal>
  );
}
