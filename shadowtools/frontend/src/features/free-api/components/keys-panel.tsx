"use client";

/* Free API "My API Keys": create, rename, extend, regenerate, enable, disable, reset, revoke, delete. The full secret shows once. */
import { copyText } from "@/components/shared/common/copy-text";
import { useEffect, useState } from "react";
import { AppAlert, AppBadge, AppButton, AppCard, AppInput, AppSelect } from "@/components/custom";
import { ConfirmModal } from "@/components/shared/modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { ApiKey, DEFAULT_RETENTION_DAYS, KeyAction, RETENTION_DAYS, createKeySchema } from "../store/models/free-api-models";
import { dismissSecret } from "../store/slice/free-api-slice";
import { freeApiOrigin } from "../services/free-api.service";
import {
  createApiKeyService,
  deleteApiKeyService,
  fetchApiKeysService,
  renameApiKeyService,
  runApiKeyActionService,
} from "../store/thunks/free-api-thunks";
import { expiryNotice, freeApiLabel, keyStatusBadgeColors, keyStatusLabel, panel, remaining } from "./ui";

/** Actions shown per key; confirmation is required for the destructive ones. */
const DESTRUCTIVE = new Set(["regenerate", "reset", "revoke", "delete"]);

interface Props {
  /** Called with the secret so the playground can use the new key straight away. */
  onUseKey: (secret: string) => void;
}

/** Key list with the create form, the one-time secret and per-key actions. */
export default function KeysPanel({ onUseKey }: Props) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const { keys, newSecret } = useAppSelector((s) => s.freeApi);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [days, setDays] = useState<number>(DEFAULT_RETENTION_DAYS);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const [pending, setPending] = useState<{ key: ApiKey; action: string } | null>(null);
  const [renaming, setRenaming] = useState<{ key: ApiKey; name: string } | null>(null);

  useEffect(() => {
    dispatch(fetchApiKeysService())
      .unwrap()
      .catch((e: string) => setMessage(String(e)));
  }, [dispatch]);

  /** Runs one thunk and shows its outcome. */
  async function run(action: Promise<unknown> & { unwrap?: () => Promise<unknown> }) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await (action.unwrap ? action.unwrap() : action);
      setMessage(t("freeApi.common.saved"));
    } catch (e) {
      setMessage(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function create(e: React.FormEvent) {
    e.preventDefault();
    const parsed = createKeySchema.safeParse({ name, description, retentionDays: days });
    if (!parsed.success) return setMessage(parsed.error.issues[0].message);
    void run(dispatch(createApiKeyService(parsed.data)));
    setName("");
    setDescription("");
  }

  /** Starts an action; destructive ones and rename wait for the dialog. */
  function act(key: ApiKey, action: string) {
    if (action === "edit") return setRenaming({ key, name: key.name });
    if (DESTRUCTIVE.has(action)) return setPending({ key, action });
    void perform(key, action);
  }

  function perform(key: ApiKey, action: string) {
    if (action === "delete") return run(dispatch(deleteApiKeyService(key.id)));
    return run(dispatch(runApiKeyActionService({ id: key.id, action: action as KeyAction, extendDays: 7 })));
  }

  const totals = {
    active: keys.filter((k) => k.status === "ACTIVE").length,
    expiring: keys.filter((k) => k.status === "EXPIRING_SOON").length,
    expired: keys.filter((k) => k.status === "EXPIRED").length,
  };
  const expiry = new Date(now + days * 86400000).toLocaleDateString();

  return (
    <AppCard className={panel}>
      <div className="space-y-1">
        <h2 className="title-section">{t("freeApi.keys.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("freeApi.keys.summary", {
            keys: keys.length,
            active: totals.active,
            expiring: totals.expiring,
            expired: totals.expired,
            requests: keys.reduce((n, k) => n + k.totalRequests, 0),
            records: keys.reduce((n, k) => n + k.records, 0),
          })}
        </p>
        <p className="text-xs text-muted-foreground">{t("freeApi.keys.retentionNote")}</p>
      </div>
      <p role="status" className="text-sm empty:sr-only">
        {message}
      </p>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={create}>
        <AppInput
          required
          maxLength={100}
          aria-label={t("freeApi.keys.nameLabel")}
          placeholder={t("freeApi.keys.namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <AppInput
          maxLength={500}
          aria-label={t("freeApi.keys.descriptionLabel")}
          placeholder={t("freeApi.keys.descriptionLabel")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <AppSelect
          aria-label={t("freeApi.keys.retentionLabel")}
          className="w-full max-w-none"
          value={String(days)}
          onValueChange={(v) => setDays(Number(v))}
          options={RETENTION_DAYS.map((d) => ({ value: String(d), label: t("freeApi.keys.daysOption", { days: d }) }))}
        />
        <AppButton type="submit" disabled={busy} className="w-full sm:w-auto sm:justify-self-start">
          {t("freeApi.keys.create")}
        </AppButton>
        <p className="text-xs text-muted-foreground sm:col-span-2">{t("freeApi.keys.expiresOn", { date: expiry })}</p>
      </form>
      {newSecret && (
        <AppAlert className="space-y-2">
          <p className="font-medium">{t("freeApi.keys.secretOnce")}</p>
          <code className="block break-all rounded-lg bg-muted/40 p-2 text-xs">X-API-Key: {newSecret}</code>
          <div className="flex flex-wrap gap-2">
            <AppButton variant="outline" size="sm" onClick={() => void copyText(newSecret, { announce: true })}>
              {t("freeApi.common.copy")}
            </AppButton>
            <AppButton
              variant="outline"
              size="sm"
              onClick={() =>
                void copyText(`curl -H "X-API-Key: ${newSecret}" ${freeApiOrigin}/api/v1/ecommerce/products`, { announce: true })
              }
            >
              {t("freeApi.keys.copyCurl")}
            </AppButton>
            <AppButton variant="outline" size="sm" onClick={() => onUseKey(newSecret)}>
              {t("freeApi.keys.openPlayground")}
            </AppButton>
            <AppButton variant="outline" size="sm" onClick={() => dispatch(dismissSecret())}>
              {t("freeApi.keys.dismiss")}
            </AppButton>
          </div>
        </AppAlert>
      )}
      {keys.length === 0 && (
        <div className="space-y-1 rounded-xl border border-dashed border-border px-3 py-6 text-center">
          <p className="text-sm font-medium">{freeApiLabel(t, "noKeysYet")}</p>
          <p className="text-xs text-muted-foreground">{freeApiLabel(t, "noKeysHint")}</p>
        </div>
      )}
      {keys.map((k) => (
        <AppCard className="min-w-0 space-y-3 rounded-xl p-4" key={k.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-medium">{k.name}</h3>
              <code className="block break-all text-xs text-muted-foreground">{k.maskedKey}</code>
            </div>
            <AppBadge variant="outline" className={cn("shrink-0", keyStatusBadgeColors[k.status])}>
              {keyStatusLabel(t, k.status)}
            </AppBadge>
          </div>
          {k.expiryWarning && (
            <p role="alert" className="text-sm font-medium text-warning">
              {expiryNotice(k.expiryWarning, t)}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {new Date(k.expiresAt).toLocaleString()} · {remaining(k.remainingHours)} · {k.totalRequests} {t("freeApi.common.requests")} ·{" "}
            {k.records} {t("freeApi.common.records")}
            {k.lastUsed ? ` · ${t("freeApi.keys.lastUsed")} ${new Date(k.lastUsed).toLocaleString()}` : ""}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {["edit", "extend", "regenerate", k.status === "DISABLED" ? "enable" : "disable", "reset", "revoke", "delete"].map((a) => (
              <AppButton
                key={a}
                variant="outline"
                size="sm"
                className={a === "revoke" || a === "delete" ? "text-error hover:text-error" : undefined}
                disabled={busy}
                onClick={() => act(k, a)}
              >
                {t(`freeApi.keys.actions.${a}`)}
              </AppButton>
            ))}
          </div>
        </AppCard>
      ))}
      <ConfirmModal
        isOpen={!!pending}
        onClose={() => setPending(null)}
        onConfirm={async () => {
          const target = pending;
          setPending(null);
          if (target) await perform(target.key, target.action);
        }}
        variant={pending?.action === "delete" || pending?.action === "revoke" ? "danger" : "warning"}
        title={t("freeApi.keys.confirmTitle", { action: pending ? t(`freeApi.keys.actions.${pending.action}`) : "" })}
        itemName={pending?.key.name}
        confirmLabel={t("freeApi.keys.confirmAction")}
        cancelLabel={t("freeApi.common.cancel")}
      />
      <ConfirmModal
        isOpen={!!renaming}
        onClose={() => setRenaming(null)}
        onConfirm={async () => {
          const target = renaming;
          setRenaming(null);
          if (target?.name.trim()) await run(dispatch(renameApiKeyService({ id: target.key.id, name: target.name.trim() })));
        }}
        variant="info"
        title={t("freeApi.keys.renameTitle")}
        confirmLabel={t("freeApi.common.save")}
        cancelLabel={t("freeApi.common.cancel")}
      >
        <AppInput
          aria-label={t("freeApi.keys.nameLabel")}
          maxLength={100}
          value={renaming?.name ?? ""}
          onChange={(e) => setRenaming((r) => (r ? { ...r, name: e.target.value } : r))}
        />
      </ConfirmModal>
    </AppCard>
  );
}
