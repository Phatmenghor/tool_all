/* Create / edit a tool (Users/Roles-style modal). New tools are always PLANNED; only the processing service can make them usable. */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { CheckInput, SelectInput, slugify, TextArea, TextInput } from "@/components/admin/entity-fields";
import type { CategorySummary, ToolSummary } from "@/types/catalog";

export const TOOL_STATUSES = ["PLANNED", "DESIGNED", "IN_PROGRESS", "IMPLEMENTED", "TESTED", "READY", "BLOCKED"];

type Props = {
  open: boolean;
  tool: ToolSummary | null; // null = create
  categories: CategorySummary[];
  onClose: () => void;
  onSave: (id: string | null, payload: Record<string, unknown>) => Promise<void>;
};

export function ToolModal({ open, tool, categories, onClose, onSave }: Props) {
  const isCreate = !tool;
  const [status, setStatus] = useState("PLANNED");
  const [featured, setFeatured] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [shortDescription, setShortDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(tool?.status ?? "PLANNED");
    setFeatured(tool?.featured ?? false);
    setCategoryId("");
    setName("");
    setSlug("");
    setSlugTouched(false);
    setShortDescription("");
    setError(null);
  }, [open, tool]);

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (isCreate) {
      if (!categoryId) return setError("Choose a category");
      if (name.trim().length < 2) return setError("Name must be at least 2 characters");
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return setError("Slug: lowercase letters, digits and dashes");
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(tool?.id ?? null, isCreate ? { categoryId, name, slug, shortDescription } : { status, featured });
      showToast.success(`${isCreate ? name : tool!.name} ${isCreate ? "created" : "updated"} successfully`);
      onClose();
    } catch (err) {
      setError((err as string) || "Could not save the tool");
    } finally {
      setBusy(false);
    }
  };

  const dirty = isCreate ? !!(name || slug || categoryId) : status !== tool?.status || featured !== tool?.featured;

  return (
    <EntityFormModal isOpen={open} onClose={onClose} isCreate={isCreate} entityName="tool" isSubmitting={busy} isDirty={dirty} error={error} onSubmit={submit}>
      {isCreate ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SelectInput id="tool-cat" label="Category" value={categoryId} onChange={setCategoryId} options={categories.map((c) => ({ value: c.id, label: c.name }))} disabled={busy} className="md:col-span-2" />
          <TextInput id="tool-name" label="Name" required value={name} onChange={(v) => { setName(v); if (!slugTouched) setSlug(slugify(v)); }} disabled={busy} />
          <TextInput id="tool-slug" label="Slug" required value={slug} onChange={(v) => { setSlugTouched(true); setSlug(slugify(v)); }} disabled={busy} placeholder="Enter slug (e.g. merge-pdf)" />
          <TextArea id="tool-desc" label="Short description" value={shortDescription} onChange={setShortDescription} disabled={busy} max={500} className="md:col-span-2" />
          <p className="text-xs text-muted-foreground md:col-span-2">New tools start as PLANNED. A tool becomes usable only when the processing service implements it.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <SelectInput id="tool-status" label="Status" value={status} onChange={setStatus} options={TOOL_STATUSES.map((s) => ({ value: s, label: s }))} disabled={busy} />
          <p className="text-xs text-muted-foreground">A tool can only be IMPLEMENTED / TESTED / READY if the processing service really implements it.</p>
          <CheckInput label="Featured" hint="Show this tool in the featured lists on the public site." checked={featured} onChange={setFeatured} disabled={busy} />
        </div>
      )}
    </EntityFormModal>
  );
}
