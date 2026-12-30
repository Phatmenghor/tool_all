/* Confirmation behind the quick row actions and bulk actions: explicit confirmation, reason or priority. */
"use client";

import { useState } from "react";
import { AppNativeSelect, AppTextarea } from "@/components/custom";
import { ConfirmModal } from "@/components/shared/modal/confirm-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { SEVERITIES } from "./testing.model";

export interface QuickRequest {
  title: string;
  description: string;
  itemName?: string;
  confirmLabel?: string;
  /** "required" needs at least 5 characters. */
  reason?: "required" | "optional";
  reasonMax?: number;
  priority?: boolean;
  run: (input: { reason: string; priority: string }) => Promise<void>;
}

export function TestingQuickDialog({ request, onClose }: { request: QuickRequest | null; onClose: () => void }) {
  return request ? <Body request={request} onClose={onClose} /> : null;
}

function Body({ request, onClose }: { request: QuickRequest; onClose: () => void }) {
  const { t } = useOptionalI18n();
  const [reason, setReason] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  return (
    <ConfirmModal
      isOpen
      onClose={onClose}
      variant="warning"
      title={request.title}
      description={request.description}
      itemName={request.itemName}
      confirmLabel={request.confirmLabel}
      onConfirm={async () => {
        if (request.reason === "required" && reason.trim().length < 5) throw new Error(t("admin.testing.errors.remarksRequired"));
        await request.run({ reason: reason.trim(), priority });
        onClose();
      }}
    >
      {request.reason && (
        <label className="block space-y-1 text-xs font-medium text-muted-foreground">
          {t("admin.testing.field.reason")}
          <AppTextarea rows={3} maxLength={request.reasonMax ?? 4000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {request.priority && (
        <label className="block space-y-1 text-xs font-medium text-muted-foreground">
          {t("admin.testing.field.priority")}
          <AppNativeSelect
            className="w-full"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={SEVERITIES.map((value) => ({ value, label: t(`admin.testing.level.${value}`) }))}
          />
        </label>
      )}
    </ConfirmModal>
  );
}
