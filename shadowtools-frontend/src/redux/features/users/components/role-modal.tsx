/* Create / edit a dynamic role: name, code and description. */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { showToast } from "@/components/shared/common/show-toast";
import type { RoleModel, RolePayload } from "../hooks/use-roles";

type Props = {
  isOpen: boolean;
  role: RoleModel | null; // null = create
  onClose: () => void;
  onSave: (payload: RolePayload, id?: string) => Promise<void>;
};

const labelCls = "text-xs font-medium text-muted-foreground";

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

  return (
    <EntityFormModal
      isOpen={isOpen}
      onClose={onClose}
      isCreate={isCreate}
      entityName="role"
      isSubmitting={busy}
      isDirty={isCreate ? !!(name || code) : true}
      error={error}
      onSubmit={submit}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="role-name" className={labelCls}>Name <span className="ml-1 text-destructive">*</span></Label>
          <Input id="role-name" value={name} onChange={(e) => setName(e.target.value)} disabled={busy} placeholder="Enter name" autoComplete="off" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="role-code" className={labelCls}>Code <span className="ml-1 text-destructive">*</span></Label>
          <Input id="role-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} disabled={busy || !isCreate} placeholder="Enter code (e.g. SUPPORT)" autoComplete="off" />
        </div>
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="role-desc" className={labelCls}>Description</Label>
          <Textarea id="role-desc" rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} disabled={busy} placeholder="Enter description" />
          <p className="text-right text-xs text-muted-foreground">{description.length}/500</p>
        </div>
      </div>
    </EntityFormModal>
  );
}
