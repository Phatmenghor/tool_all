/* Create / edit a catalog (Users/Roles-style modal). */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { FormSection, SelectInput, slugify, TextArea, TextInput } from "@/components/admin/entity-fields";
import type { CatalogSummary } from "@/features/catalogs";
import { getErrorMessage } from "@/lib/errors";

const STATUS = ["PLANNED", "ACTIVE", "DISABLED"].map((s) => ({ value: s, label: s }));
const EMPTY = { name: "", slug: "", icon: "", status: "PLANNED", description: "", seoTitle: "", seoDescription: "", introContent: "" };

type Props = {
  open: boolean;
  catalog: CatalogSummary | null; // null = create
  onClose: () => void;
  onSave: (id: string | null, payload: Record<string, unknown>) => Promise<void>;
};

export function CatalogModal({ open, catalog, onClose, onSave }: Props) {
  const isCreate = !catalog;
  const [form, setForm] = useState(EMPTY);
  const [initial, setInitial] = useState(JSON.stringify(EMPTY));
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const next = catalog
      ? {
          name: catalog.name,
          slug: catalog.slug,
          icon: catalog.icon ?? "",
          status: catalog.status as string,
          description: catalog.description ?? "",
          seoTitle: catalog.seoTitle ?? "",
          seoDescription: catalog.seoDescription ?? "",
          introContent: catalog.introContent ?? "",
        }
      : EMPTY;
    setForm(next);
    setInitial(JSON.stringify(next));
    setSlugTouched(false);
    setError(null);
  }, [open, catalog]);

  const set = (k: keyof typeof EMPTY) => (v: string) =>
    setForm((f) => ({ ...f, [k]: v, ...(k === "name" && isCreate && !slugTouched ? { slug: slugify(v) } : {}) }));

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (form.name.trim().length < 2) return setError("Name must be at least 2 characters");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug.trim())) return setError("Slug: lowercase letters, digits and dashes");
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { ...form, name: form.name.trim(), slug: form.slug.trim() };
      await onSave(catalog?.id ?? null, payload);
      showToast.success(`${form.name} ${isCreate ? "created" : "updated"} successfully`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the catalog"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <EntityFormModal
      isOpen={open}
      onClose={onClose}
      isCreate={isCreate}
      entityName="catalog"
      isSubmitting={busy}
      isDirty={JSON.stringify(form) !== initial}
      error={error}
      onSubmit={submit}
      size="2xl"
    >
      <div className="space-y-6">
        <FormSection title="General">
          <TextInput id="cat-name" label="Name" required value={form.name} onChange={set("name")} disabled={busy} />
          <SelectInput id="cat-status" label="Status" value={form.status} onChange={set("status")} options={STATUS} disabled={busy} />
          <TextInput
            id="cat-slug"
            label="Slug"
            required
            value={form.slug}
            onChange={(v) => {
              setSlugTouched(true);
              set("slug")(slugify(v));
            }}
            disabled={busy}
            placeholder="Enter slug (e.g. image-tools)"
          />
          <TextInput
            id="cat-icon"
            label="Icon"
            value={form.icon}
            onChange={set("icon")}
            disabled={busy}
            placeholder="Enter icon name (e.g. FileText)"
          />
          <TextArea
            id="cat-desc"
            label="Description"
            value={form.description}
            onChange={set("description")}
            disabled={busy}
            className="md:col-span-2"
          />
        </FormSection>
        <FormSection title="SEO & Content" description="Shown on the public catalog page and in search results.">
          <TextInput
            id="cat-seo"
            label="SEO title"
            value={form.seoTitle}
            onChange={set("seoTitle")}
            disabled={busy}
            className="md:col-span-2"
          />
          <TextArea
            id="cat-seod"
            label="SEO description"
            value={form.seoDescription}
            onChange={set("seoDescription")}
            disabled={busy}
            max={400}
            className="md:col-span-2"
          />
          <TextArea
            id="cat-intro"
            label="Intro content"
            value={form.introContent}
            onChange={set("introContent")}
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
