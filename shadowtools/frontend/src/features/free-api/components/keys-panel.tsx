"use client";

/**
 * Free API - "My API Keys": create, rename, extend, regenerate, enable, disable, reset, revoke, delete.
 * The full secret is shown once, right after create or regenerate.
 */
import { useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { ApiKey, DEFAULT_RETENTION_DAYS, KeyAction, RETENTION_DAYS, createKeySchema } from "../store/models/free-api-models";
import { dismissSecret } from "../store/slice/free-api-slice";
import {
  createApiKeyService,
  deleteApiKeyService,
  fetchApiKeysService,
  renameApiKeyService,
  runApiKeyActionService,
} from "../store/thunks/free-api-thunks";
import { Translate, button, expiryNotice, input, panel, primary, remaining } from "./ui";

/** Actions shown per key; confirmation is required for the destructive ones. */
const DESTRUCTIVE = new Set(["regenerate", "reset", "revoke", "delete"]);

interface Props {
  t: Translate;
  /** Called with the secret so the playground can use the new key straight away. */
  onUseKey: (secret: string) => void;
}

export default function KeysPanel({ t, onUseKey }: Props) {
  const dispatch = useAppDispatch();
  const { keys, newSecret } = useAppSelector((s) => s.freeApi);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [days, setDays] = useState<number>(DEFAULT_RETENTION_DAYS);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());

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
      setMessage(t("Saved", "បានរក្សាទុក"));
    } catch (e) {
      setMessage(String(e instanceof Error ? e.message : e));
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

  function act(key: ApiKey, action: string) {
    if (action === "edit") {
      const next = prompt(t("Name", "ឈ្មោះ"), key.name);
      if (next) void run(dispatch(renameApiKeyService({ id: key.id, name: next })));
      return;
    }
    if (DESTRUCTIVE.has(action) && !confirm(`${action} ${key.name}?`)) return;
    if (action === "delete") void run(dispatch(deleteApiKeyService(key.id)));
    else void run(dispatch(runApiKeyActionService({ id: key.id, action: action as KeyAction, extendDays: 7 })));
  }

  const totals = {
    active: keys.filter((k) => k.status === "ACTIVE").length,
    expiring: keys.filter((k) => k.status === "EXPIRING_SOON").length,
    expired: keys.filter((k) => k.status === "EXPIRED").length,
  };
  const expiry = new Date(now + days * 86400000).toLocaleDateString();

  return (
    <section className={panel}>
      <h2 className="text-xl font-semibold">{t("My API Keys", "សោ API របស់ខ្ញុំ")}</h2>
      <p role="status">{message}</p>
      <p>
        {keys.length} {t("keys", "សោ")} · {totals.active} {t("active", "សកម្ម")} · {totals.expiring} {t("expiring", "ជិតផុតកំណត់")} ·{" "}
        {totals.expired} {t("expired", "ផុតកំណត់")} · {keys.reduce((n, k) => n + k.totalRequests, 0)} {t("requests", "សំណើ")} ·{" "}
        {keys.reduce((n, k) => n + k.records, 0)} {t("records", "កំណត់ត្រា")}
      </p>
      <p>
        {t(
          "Your personal data will be stored for 7 days by default. You can extend the storage period before expiration.",
          "ទិន្នន័យផ្ទាល់ខ្លួនរក្សាទុក ៧ ថ្ងៃតាមលំនាំដើម។ អ្នកអាចបន្ថែមមុនផុតកំណត់។",
        )}
      </p>
      <form className="space-y-3" onSubmit={create}>
        <input
          className={input}
          required
          maxLength={100}
          aria-label="Name"
          placeholder={t("Key name", "ឈ្មោះសោ")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className={input}
          maxLength={500}
          aria-label="Description"
          placeholder={t("Description", "ការពិពណ៌នា")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <select aria-label="Retention" className={input} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {RETENTION_DAYS.map((d) => (
            <option value={d} key={d}>
              {d} {t("days", "ថ្ងៃ")}
            </option>
          ))}
        </select>
        <p className="text-sm">
          {t("Expires on", "ផុតកំណត់នៅ")} {expiry}
        </p>
        <button className={primary} disabled={busy}>
          {t("Create API Key", "បង្កើតសោ")}
        </button>
      </form>
      {newSecret && (
        <div className={panel}>
          <p>{t("Copy now. This secret appears once.", "ចម្លងឥឡូវ។ សោនេះបង្ហាញតែម្តង។")}</p>
          <code className="break-all">X-API-Key: {newSecret}</code>
          <button className={button} onClick={() => navigator.clipboard.writeText(newSecret)}>
            {t("Copy", "ចម្លង")}
          </button>
          <button className={button} onClick={() => onUseKey(newSecret)}>
            {t("Open Playground", "បើកកន្លែងសាកល្បង")}
          </button>
          <button className={button} onClick={() => dispatch(dismissSecret())}>
            {t("Dismiss", "បិទ")}
          </button>
        </div>
      )}
      {keys.map((k) => (
        <article className={panel} key={k.id}>
          <h3>
            {k.name} · {k.maskedKey} · {k.status}
          </h3>
          {k.expiryWarning && (
            <p role="alert" className="font-semibold text-orange-600">
              {expiryNotice(k.expiryWarning, t)}
            </p>
          )}
          <p>
            {new Date(k.expiresAt).toLocaleString()} · {remaining(k.remainingHours)} · {k.totalRequests} {t("requests", "សំណើ")} ·{" "}
            {k.records} {t("records", "កំណត់ត្រា")}
            {k.lastUsed ? ` · ${t("last used", "ប្រើចុងក្រោយ")} ${new Date(k.lastUsed).toLocaleString()}` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            {["edit", "extend", "regenerate", k.status === "DISABLED" ? "enable" : "disable", "reset", "revoke", "delete"].map((a) => (
              <button key={a} className={button} disabled={busy} onClick={() => act(k, a)}>
                {a}
              </button>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
