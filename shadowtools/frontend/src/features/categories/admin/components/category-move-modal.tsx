/* Move a subcategory to another category, or a group to another subcategory. */
"use client";

import { useState } from "react";
import { SelectInput } from "@/components/admin/entity-fields";
import { showToast } from "@/components/shared/common/show-toast";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { moveTargets } from "../store/models/tree";
import type { CategoryNode } from "@/features/categories";

export interface CategoryMoveModalProps {
  node: CategoryNode | null;
  tree: readonly CategoryNode[];
  onClose: () => void;
  onMove: (node: CategoryNode, parentId: string) => Promise<void>;
}

/** Picks the new parent; the list only has parents that keep the three-level rule. */
export function CategoryMoveModal({ node, tree, onClose, onMove }: CategoryMoveModalProps) {
  const { t } = useOptionalI18n();
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = node ? moveTargets(tree, node).filter((o) => o.value !== node.parentId) : [];

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (!node || !target) return setError(t("admin.categories.pickParent"));
    setBusy(true);
    try {
      await onMove(node, target);
      showToast.success(t("admin.categories.moved", { name: node.name }));
      setTarget("");
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, t("admin.categories.moveFailed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <EntityFormModal
      isOpen={!!node}
      onClose={onClose}
      isCreate={false}
      entityName={node?.name ?? ""}
      isSubmitting={busy}
      isDirty={!!target}
      error={error}
      onSubmit={submit}
      size="md"
      title={t("admin.categories.moveTitle", { name: node?.name ?? "" })}
      submitLabel={t("admin.categories.move")}
    >
      <SelectInput
        id="move-parent"
        label={t("admin.categories.newParent")}
        required
        value={target}
        onChange={setTarget}
        options={options}
        disabled={busy}
      />
    </EntityFormModal>
  );
}
