/* Create / edit a dynamic role: name, code and description. */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { TextArea, TextInput } from "@/components/admin/entity-fields";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { showToast } from "@/components/shared/common/show-toast";
import type { RoleModel, RolePayload } from "../hooks/use-roles";

type Props = {
  isOpen: boolean;
  role: RoleModel | null; // null = create
  onClose: () => void;
  onSave: (payload: RolePayload, id?: string) => Promise<void>;
};

/** Create / edit dialog for a role. */
export default function RoleModal({ isOpen, role, onClose, onSave }: Props) {
  const { t } = useOptionalI18n();
  const isCreate = !role;
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setName(role?.name ?? "");
    setCode(role?.code ?? "");
    setDescription(role?.description ?? "");
    setError(null);
  }, [isOpen, role]);

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (!name.trim()) return setError(t("admin.roles.nameRequired"));
    if (isCreate && !/^[A-Za-z][A-Za-z0-9_]{1,49}$/.test(code)) return setError(t("admin.roles.codeInvalid"));
    setBusy(true);
    setError(null);
    try {
      await onSave({ code: isCreate ? code : undefined, name, description }, role?.id);
      showToast.success(t(isCreate ? "admin.roles.created" : "admin.roles.updated", { name }));
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, t("admin.roles.saveFailed")));
    } finally {
      setBusy(false);
    }
  };

  const dirty = isCreate ? !!(name || code || description) : name !== (role?.name ?? "") || description !== (role?.description ?? "");

  return (
    <EntityFormModal
      isOpen={isOpen}
      onClose={onClose}
      isCreate={isCreate}
      entityName={t("entities.role")}
      isSubmitting={busy}
      isDirty={dirty}
      error={error}
      onSubmit={submit}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextInput id="role-name" label={t("admin.common.name")} required value={name} onChange={setName} disabled={busy} />
        <TextInput
          id="role-code"
          label={t("admin.common.code")}
          required
          value={code}
          onChange={(v) => setCode(v.toUpperCase())}
          disabled={busy || !isCreate}
          placeholder={t("admin.roles.codePlaceholder")}
        />
        {!isCreate && <p className="text-xs text-muted-foreground md:col-span-2">{t("admin.roles.codeReadOnly")}</p>}
        <TextArea
          id="role-desc"
          label={t("admin.common.description")}
          value={description}
          onChange={setDescription}
          disabled={busy}
          rows={3}
          max={500}
          className="md:col-span-2"
        />
      </div>
    </EntityFormModal>
  );
}
