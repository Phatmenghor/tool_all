"use client";

/* Free API student dashboard: usage, request statistics and reset buttons for the chosen key. */
import { Activity, CalendarDays, CheckCircle2, Clock, Database, HardDrive, Hourglass, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppButton, AppCard, AppInput, AppProgress, AppSelect, StatCard } from "@/components/custom";
import { ConfirmModal } from "@/components/shared/modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import {
  fetchApiKeyStatisticsService,
  fetchApiKeyUsageService,
  fetchApiKeysService,
  runApiKeyActionService,
} from "../store/thunks/free-api-thunks";
import { PlaygroundResult, freeApiOrigin, sendPlaygroundRequest } from "../services/free-api.service";
import { downloadText, expiryNotice, freeApiLabel, panel, remaining } from "./ui";

const megabytes = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

/** Usage numbers, charts and sandbox tools for the selected key. */
export default function DashboardPanel({ apiKey }: { apiKey: string }) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const { keys, usage, statistics } = useAppSelector((s) => s.freeApi);
  const [keyId, setKeyId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [resource, setResource] = useState("ecommerce/products");
  const [recordId, setRecordId] = useState("1");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    dispatch(fetchApiKeysService())
      .unwrap()
      .catch((e: string) => setMessage(String(e)));
  }, [dispatch]);

  const selected = keyId ?? keys[0]?.id ?? null;
  useEffect(() => {
    if (selected === null) return;
    dispatch(fetchApiKeyUsageService(selected));
    dispatch(fetchApiKeyStatisticsService(selected));
  }, [dispatch, selected]);

  async function resetData() {
    if (selected === null) return;
    try {
      await dispatch(runApiKeyActionService({ id: selected, action: "reset" })).unwrap();
      dispatch(fetchApiKeyUsageService(selected));
      setMessage(t("freeApi.dashboard.dataReset"));
    } catch (e) {
      setMessage(getErrorMessage(e));
    }
  }

  /** Runs a sandbox call with the key typed in the playground (the key list never holds secrets). */
  async function sandboxCall(method: "GET" | "POST", path: string, body?: unknown): Promise<PlaygroundResult | null> {
    if (!apiKey) {
      setMessage(t("freeApi.dashboard.needKey"));
      return null;
    }
    const op = { id: path, method, path, description: "", security: [], query: [], example: {}, upload: false };
    return sendPlaygroundRequest({
      op,
      url: freeApiOrigin + path,
      apiKey,
      practiceToken: "",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function restore() {
    if (!/^[1-9]\d*$/.test(recordId)) return setMessage(t("freeApi.common.invalidId"));
    const answer = await sandboxCall("POST", "/api/v1/sandbox/restore", { resource, id: Number(recordId) });
    if (answer) setMessage(answer.status === 200 ? t("freeApi.dashboard.restored") : `${answer.status}`);
  }

  async function exportData() {
    const answer = await sandboxCall("GET", "/api/v1/sandbox/export");
    if (answer?.status === 200) downloadText("sandbox-export.json", answer.text);
    else if (answer) setMessage(`${answer.status}`);
  }

  const max = Math.max(1, ...(statistics?.daily.map((d) => d.count) ?? [1]));
  const warning = keys.find((k) => k.id === selected)?.expiryWarning;
  const tiles = [
    [Activity, t("freeApi.dashboard.totalRequests"), statistics?.totalRequests],
    [CalendarDays, t("freeApi.dashboard.today"), statistics?.requestsToday],
    [CheckCircle2, t("freeApi.dashboard.successful"), statistics?.successful],
    [XCircle, t("freeApi.dashboard.failed"), statistics?.failed],
    [Clock, t("freeApi.dashboard.avgResponse"), statistics ? `${statistics.averageResponseMs} ms` : undefined],
    [Database, t("freeApi.dashboard.personalRecords"), usage ? `${usage.records} / ${usage.maxRecords}` : undefined],
    [
      HardDrive,
      t("freeApi.dashboard.uploadStorage"),
      usage ? `${megabytes(usage.uploadBytes)} / ${megabytes(usage.maxUploadBytes)}` : undefined,
    ],
    [Hourglass, t("freeApi.dashboard.timeLeft"), usage ? remaining(usage.remainingHours) : undefined],
  ] as const;

  return (
    <section className="space-y-4">
      <p role="status" className="text-sm empty:sr-only">
        {message}
      </p>
      {keys.length === 0 ? (
        <AppCard className={`${panel} flex flex-col items-center text-center`}>
          <p className="text-sm text-muted-foreground">{t("freeApi.dashboard.createFirst")}</p>
          <AppButton asChild size="sm">
            <Link href="/free-api/my-keys">{t("freeApi.keys.create")}</Link>
          </AppButton>
        </AppCard>
      ) : (
        <>
          <AppSelect
            aria-label={t("freeApi.dashboard.keyLabel")}
            className="w-full max-w-none"
            value={String(selected ?? "")}
            onValueChange={(v) => setKeyId(Number(v))}
            options={keys.map((k) => ({ value: String(k.id), label: `${k.name} · ${k.maskedKey}` }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tiles.map(([icon, label, value]) => (
              <StatCard key={label} icon={icon} label={label} value={String(value ?? "–")} />
            ))}
          </div>
          {statistics && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <AppCard className={panel}>
                <h3 className="title-card">{t("freeApi.dashboard.daily")}</h3>
                {statistics.daily.length === 0 && <p className="text-xs text-muted-foreground">{t("freeApi.dashboard.noData")}</p>}
                {statistics.daily.map((d) => (
                  <div key={d.date} className="flex items-center gap-2 text-xs">
                    <span className="w-24 shrink-0 tabular-nums">{d.date}</span>
                    <AppProgress aria-hidden="true" className="h-3 flex-1" value={(d.count / max) * 100} />
                    <span>{d.count}</span>
                  </div>
                ))}
              </AppCard>
              <AppCard className={panel}>
                <h3 className="title-card">{t("freeApi.dashboard.topEndpoints")}</h3>
                {statistics.topEndpoints.length === 0 && <p className="text-xs text-muted-foreground">{t("freeApi.dashboard.noData")}</p>}
                {statistics.topEndpoints.map((e) => (
                  <p key={e.endpoint} className="break-all text-xs">
                    {e.count} · {e.endpoint}
                  </p>
                ))}
                <h3 className="title-card">{t("freeApi.dashboard.methods")}</h3>
                <p className="text-xs">
                  {Object.entries(statistics.methods)
                    .map(([m, n]) => `${m} ${n}`)
                    .join(" · ")}
                </p>
                <h3 className="title-card">{t("freeApi.dashboard.statuses")}</h3>
                <p className="text-xs">
                  {Object.entries(statistics.statuses)
                    .map(([s, n]) => `${s}: ${n}`)
                    .join(" · ")}
                </p>
              </AppCard>
            </div>
          )}
          {warning && (
            <p role="alert" className="font-medium text-warning">
              {expiryNotice(warning, t)}
            </p>
          )}
          <AppCard className={panel}>
            <h3 className="title-card">{t("freeApi.dashboard.restoreTitle")}</h3>
            {!apiKey && <p className="text-xs text-muted-foreground">{freeApiLabel(t, "sandboxKeyHint")}</p>}
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto_auto] sm:items-center">
              <AppInput aria-label={t("freeApi.dashboard.resource")} value={resource} onChange={(e) => setResource(e.target.value)} />
              <AppInput
                inputMode="numeric"
                aria-label={t("freeApi.dashboard.recordId")}
                value={recordId}
                onChange={(e) => setRecordId(e.target.value)}
              />
              <AppButton variant="outline" size="sm" onClick={restore}>
                {t("freeApi.dashboard.restore")}
              </AppButton>
              <AppButton variant="outline" size="sm" onClick={exportData}>
                {t("freeApi.dashboard.export")}
              </AppButton>
            </div>
          </AppCard>
          <div className="flex justify-end">
            <AppButton
              variant="outline"
              size="sm"
              className="w-full text-error hover:text-error sm:w-auto"
              onClick={() => setConfirmReset(true)}
            >
              {t("freeApi.dashboard.resetAll")}
            </AppButton>
          </div>
          <ConfirmModal
            isOpen={confirmReset}
            onClose={() => setConfirmReset(false)}
            onConfirm={async () => {
              setConfirmReset(false);
              await resetData();
            }}
            variant="warning"
            title={t("freeApi.dashboard.resetConfirm")}
            confirmLabel={t("freeApi.keys.confirmAction")}
            cancelLabel={t("freeApi.common.cancel")}
          />
        </>
      )}
    </section>
  );
}
