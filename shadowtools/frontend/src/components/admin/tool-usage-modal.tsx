/* Create / edit one usage record (admin). Same modal pattern as the setting and category modals. */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { CheckInput, FieldShell, SelectInput, TextInput } from "@/components/admin/entity-fields";
import { ToolSlugCombobox } from "@/components/admin/tool-slug-combobox";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  USAGE_SOURCES,
  type ToolUsageLogResponse,
  type UsageSource,
} from "@/features/tool-usage/store/models/response/tool-usage-response";
import type { CreateToolUsageRequest, UpdateToolUsageRequest } from "@/features/tool-usage/store/models/request/tool-usage-request";

type Props = {
  open: boolean;
  /** null = create. */
  record: ToolUsageLogResponse | null;
  onClose: () => void;
  onCreate: (body: CreateToolUsageRequest) => Promise<void>;
  onUpdate: (body: UpdateToolUsageRequest) => Promise<void>;
};

/** "2026-12-23T08:30:00.123" -> value of a datetime-local input ("2026-12-23T08:30"). */
const toInput = (iso?: string | null) => (iso ? iso.slice(0, 16) : "");
/** datetime-local value -> API date-time. */
const toApi = (v: string) => (v ? (v.length === 16 ? `${v}:00` : v) : undefined);

export function ToolUsageModal({ open, record, onClose, onCreate, onUpdate }: Props) {
  const { t } = useOptionalI18n();
  const isCreate = !record;
  const [toolSlug, setToolSlug] = useState("");
  const [userId, setUserId] = useState("");
  const [clearUser, setClearUser] = useState(false);
  const [guestKey, setGuestKey] = useState("");
  const [source, setSource] = useState<UsageSource>("MANUAL");
  const [occurredAt, setOccurredAt] = useState("");
  const [test, setTest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setToolSlug(record?.toolSlug ?? "");
    setUserId(record?.userId ?? "");
    setClearUser(false);
    setGuestKey(record?.guestKey ?? "");
    setSource(record?.source ?? "MANUAL");
    setOccurredAt(toInput(record?.occurredAt));
    setTest(record?.test ?? false);
    setError(null);
  }, [open, record]);

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    if (!toolSlug) return setError(t("admin.usage.form.toolRequired"));
    setBusy(true);
    setError(null);
    try {
      const common = { toolSlug, source, occurredAt: toApi(occurredAt), test };
      if (isCreate) {
        await onCreate({ ...common, userId: userId.trim() || undefined, guestKey: guestKey.trim() || undefined });
      } else {
        await onUpdate({
          id: record.id,
          ...common,
          userId: !clearUser && userId.trim() && userId.trim() !== record.userId ? userId.trim() : undefined,
          clearUser: clearUser || undefined,
          guestKey: guestKey.trim() && guestKey.trim() !== record.guestKey ? guestKey.trim() : undefined,
        });
      }
      onClose();
    } catch (err) {
      setError(typeof err === "string" && err ? err : t("admin.usage.form.saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  const dirty = isCreate
    ? !!toolSlug
    : toolSlug !== record.toolSlug ||
      source !== record.source ||
      test !== record.test ||
      clearUser ||
      toInput(record.occurredAt) !== occurredAt ||
      userId !== (record.userId ?? "") ||
      guestKey !== (record.guestKey ?? "");

  return (
    <EntityFormModal
      isOpen={open}
      onClose={onClose}
      isCreate={isCreate}
      entityName={t("admin.usage.form.entity")}
      isSubmitting={busy}
      isDirty={dirty}
      error={error}
      onSubmit={submit}
      size="lg"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FieldShell
          id="usage-tool"
          label={t("admin.usage.form.tool")}
          required
          className="sm:col-span-2"
          hint={<p className="text-xs text-muted-foreground">{t("admin.usage.form.toolHint")}</p>}
        >
          <ToolSlugCombobox
            id="usage-tool"
            value={toolSlug}
            valueLabel={record?.toolSlug === toolSlug ? record.toolName : undefined}
            onValueChange={setToolSlug}
            placeholder={t("admin.usage.form.tool")}
            searchPlaceholder={t("admin.usage.filters.tool")}
          />
        </FieldShell>
        <TextInput
          id="usage-user"
          label={t("admin.usage.form.user")}
          value={userId}
          onChange={setUserId}
          disabled={busy || clearUser}
          placeholder="00000000-0000-0000-0000-000000000000"
          hint={t("admin.usage.form.userHint")}
        />
        <TextInput
          id="usage-guest"
          label={t("admin.usage.form.guestKey")}
          value={guestKey}
          onChange={setGuestKey}
          disabled={busy}
          placeholder="guest-key"
          hint={t("admin.usage.form.guestHint")}
        />
        <SelectInput
          id="usage-source"
          label={t("admin.usage.form.source")}
          value={source}
          onChange={(v) => setSource(v as UsageSource)}
          options={USAGE_SOURCES.map((s) => ({ value: s, label: t(`admin.usage.sources.${s}`) }))}
          disabled={busy}
        />
        <TextInput
          id="usage-when"
          label={t("admin.usage.form.occurredAt")}
          type="datetime-local"
          value={occurredAt}
          onChange={setOccurredAt}
          disabled={busy}
        />
        {!isCreate && record.userId && (
          <CheckInput
            id="usage-clear-user"
            label={t("admin.usage.form.clearUser")}
            checked={clearUser}
            onChange={setClearUser}
            disabled={busy}
            className="sm:col-span-2"
          />
        )}
        <CheckInput
          id="usage-test"
          label={t("admin.usage.form.test")}
          hint={t("admin.usage.form.testHint")}
          checked={test}
          onChange={setTest}
          disabled={busy}
          className="sm:col-span-2"
        />
      </div>
    </EntityFormModal>
  );
}
