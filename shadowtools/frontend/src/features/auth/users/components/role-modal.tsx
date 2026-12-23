/* Create / edit a dynamic role: name, code and description. */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { TextArea, TextInput } from "@/components/admin/entity-fields";
import { getErrorMessage } from "@/lib/errors";
import { showToast } from "@/components/shared/common/show-toast";
import type { RoleModel, RolePayload } from "../hooks/use-roles";

type Props = {
  isOpen: boolean;
  role: RoleModel | null; // null = create
  onClose: () => void;
  onSave: (payload: RolePayload, id?: string) => Promise<void>;
};

export default function RoleModal({ isOpen, role, onClose, onSave }: Props) {
  const isCreate = !role;
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(role?.name ?? "");
    setCode(role?.code ?? "");
    setDescription(role?.description ?? "");
    setError(null);
  }, [isOpen, role]);

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (!name.trim()) return setError("Name is required");
    if (isCreate && !/^[A-Za-z][A-Za-z0-9_]{1,49}$/.test(code)) return setError("Code: letters, digits, underscore (2-50)");
    setBusy(true);
    setError(null);
    try {
      await onSave({ code: isCreate ? code : undefined, name, description }, role?.id);
      showToast.success(`Role "${name}" ${isCreate ? "created" : "updated"} successfully`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't save the role. Please try again."));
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
      entityName="role"
      isSubmitting={busy}
      isDirty={dirty}
      error={error}
      onSubmit={submit}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextInput id="role-name" label="Name" required value={name} onChange={setName} disabled={busy} />
        <TextInput
          id="role-code"
          label="Code"
          required
          value={code}
          onChange={(v) => setCode(v.toUpperCase())}
          disabled={busy || !isCreate}
          placeholder="Enter code (e.g. SUPPORT)"
        />
        {!isCreate && (
          <p className="text-xs text-muted-foreground md:col-span-2">The code is read-only: it is what users and permissions refer to.</p>
        )}
        <TextArea
          id="role-desc"
          label="Description"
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
