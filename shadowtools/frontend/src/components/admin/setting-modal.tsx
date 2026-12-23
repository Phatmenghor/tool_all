/* Create / edit a site setting (Users/Roles-style modal). */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { TextArea, TextInput } from "@/components/admin/entity-fields";
import type { SiteSetting } from "@/features/catalogs/admin/store/models/settings";
import { getErrorMessage } from "@/lib/errors";

type Props = {
  open: boolean;
  setting: SiteSetting | null; // null = create
  onClose: () => void;
  onSave: (payload: { key: string; value: string; description: string }, isCreate: boolean) => Promise<void>;
};

export function SettingModal({ open, setting, onClose, onSave }: Props) {
  const isCreate = !setting;
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKey(setting?.key ?? "");
    setValue(setting?.value ?? "");
    setDescription(setting?.description ?? "");
    setError(null);
  }, [open, setting]);

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (isCreate && !/^[a-z0-9._-]+$/.test(key)) return setError("Key: lowercase letters, digits, dot, dash, underscore");
    setBusy(true);
    setError(null);
    try {
      await onSave({ key, value, description }, isCreate);
      showToast.success(`${key} ${isCreate ? "created" : "saved"} successfully`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the setting"));
    } finally {
      setBusy(false);
    }
  };

  const dirty = isCreate ? !!(key || value) : value !== (setting?.value ?? "") || description !== (setting?.description ?? "");

  return (
    <EntityFormModal
      isOpen={open}
      onClose={onClose}
      isCreate={isCreate}
      entityName="setting"
      isSubmitting={busy}
      isDirty={dirty}
      error={error}
      onSubmit={submit}
      size="lg"
    >
      <div className="grid grid-cols-1 gap-4">
        <TextInput
          id="setting-key"
          label="Key"
          required
          value={key}
          onChange={setKey}
          disabled={busy || !isCreate}
          placeholder="Enter key (e.g. site.announcement)"
        />
        <TextArea id="setting-value" label="Value" value={value} onChange={setValue} disabled={busy} rows={4} max={2000} />
        <TextArea id="setting-desc" label="Description" value={description} onChange={setDescription} disabled={busy} max={255} rows={2} />
      </div>
    </EntityFormModal>
  );
}
