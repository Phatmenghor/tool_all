"use client";

import { providerSchema, type ProviderRequest, type Provider } from "@/features/providers";
import { useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { AppInput, AppTextarea, AppCheckboxField } from "@/components/custom";
import { Label } from "@/components/ui/label";
import { showToast } from "@/components/shared/common/show-toast";
import { useI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";

const field = "grid gap-2 text-sm font-medium";

/** Displays provider settings and saves permitted edits. */
export function ProviderEditModal({
  provider,
  canEdit,
  close,
  onSave,
  saved,
}: {
  provider: Provider;
  canEdit: boolean;
  close: () => void;
  onSave: (settings: ProviderRequest) => Promise<Provider>;
  saved: () => void;
}) {
  const { t } = useI18n();
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <EntityFormModal
      isOpen
      onClose={close}
      isCreate={false}
      entityName={t("providers.provider")}
      title={provider.display_name}
      isDirty={dirty && canEdit}
      isSubmitting={busy}
      error={error}
      onSubmit={async (event) => {
        event?.preventDefault();
        if (!canEdit || !event) return;
        const fields = new FormData(event.currentTarget);
        const result = providerSchema.safeParse({
          display_name: String(fields.get("name") ?? ""),
          status: fields.has("enabled"),
          priority: Number(fields.get("priority")),
          manual_upload_enabled: fields.has("manual"),
          allowed_origins:
            provider.provider_code === "PEERTUBE"
              ? String(fields.get("origins") ?? "")
                  .split("\n")
                  .map((line) => line.trim())
                  .filter(Boolean)
              : undefined,
        });
        if (!result.success) {
          setError(t("validation.correctFields"));
          return;
        }
        const { status, ...settings } = result.data;
        setBusy(true);
        setError("");
        try {
          await onSave({ ...settings, enabled: status });
          showToast.success(t("notifications.saved"));
          saved();
        } catch (problem) {
          setError(getErrorMessage(problem));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset
        className="grid gap-4"
        disabled={!canEdit || busy}
        onChange={() => setDirty(true)}
      >
        <Label className={field}>
          {t("common.name")}
          <AppInput
            name="name"
            maxLength={50}
            defaultValue={provider.display_name}
            required
          />
        </Label>
        <Label className={field}>
          {t("providers.priority")}
          <AppInput
            name="priority"
            type="number"
            min={1}
            max={1000}
            defaultValue={provider.priority}
          />
        </Label>
        <AppCheckboxField
          name="enabled"
          label={t("common.enabled")}
          defaultChecked={provider.enabled}
          disabled={!canEdit || busy}
          onChange={() => setDirty(true)}
          onLabel={t("common.enabled")}
          offLabel={t("common.disabled")}
        />
        <AppCheckboxField
          name="manual"
          label={t("providers.manualUpload")}
          defaultChecked={provider.manual_upload_enabled}
          disabled={!canEdit || busy}
          onChange={() => setDirty(true)}
          onLabel={t("common.enabled")}
          offLabel={t("common.disabled")}
        />
        {provider.provider_code === "PEERTUBE" && (
          <Label className={field}>
            {t("providers.instances")}
            <AppTextarea
              name="origins"
              rows={4}
              defaultValue={provider.allowed_origins?.join("\n")}
            />
          </Label>
        )}
        <p className="text-sm text-muted-foreground">
          {t(
            provider.account_configured
              ? "providers.account"
              : "providers.noAccount",
          )}{" "}
          · {t("providers.apiUpload")}{" "}
          {t(
            provider.auto_upload_available
              ? "providers.available"
              : "providers.unavailable",
          )}
        </p>
      </fieldset>
    </EntityFormModal>
  );
}
