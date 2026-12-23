/* Create / edit a site setting (Users/Roles-style modal). */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { TextArea, TextInput } from "@/components/admin/entity-fields";
import type { SiteSetting } from "@/features/categories/admin/store/models/settings";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";

type Props = {
  open: boolean;
  setting: SiteSetting | null; // null = create
  onClose: () => void;
  onSave: (payload: { key: string; value: string; description: string }, isCreate: boolean) => Promise<void>;
};

/** Create / edit dialog for a site setting. */
export function SettingModal({ open, setting, onClose, onSave }: Props) {
  const { t } = useOptionalI18n();
  const isCreate = !setting;
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setKey(setting?.key ?? "");
    setValue(setting?.value ?? "");
    setDescription(setting?.description ?? "");
    setError(null);
  }, [open, setting]);

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (isCreate && !/^[a-z0-9._-]+$/.test(key)) return setError(t("admin.settings.keyInvalid"));
    setBusy(true);
    setError(null);
    try {
      await onSave({ key, value, description }, isCreate);
      showToast.success(t(isCreate ? "admin.settings.created" : "admin.settings.saved", { key }));
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, t("admin.settings.saveFailed")));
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
      entityName={t("entities.setting")}
      isSubmitting={busy}
      isDirty={dirty}
      error={error}
      onSubmit={submit}
      size="lg"
    >
      <div className="grid grid-cols-1 gap-4">
        <TextInput
          id="setting-key"
          label={t("admin.settings.key")}
          required
          value={key}
          onChange={setKey}
          disabled={busy || !isCreate}
          placeholder={t("admin.settings.keyPlaceholder")}
        />
        <TextArea
          id="setting-value"
          label={t("admin.settings.value")}
          value={value}
          onChange={setValue}
          disabled={busy}
          rows={4}
          max={2000}
        />
        <TextArea
          id="setting-desc"
          label={t("admin.common.description")}
          value={description}
          onChange={setDescription}
          disabled={busy}
          max={255}
          rows={2}
        />
      </div>
    </EntityFormModal>
  );
}
