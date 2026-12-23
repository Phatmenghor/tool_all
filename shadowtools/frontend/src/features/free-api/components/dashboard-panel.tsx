"use client";

/**
 * Free API - student dashboard: usage, request statistics and reset buttons for the chosen key.
 */
import { useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import {
  fetchApiKeyStatisticsService,
  fetchApiKeyUsageService,
  fetchApiKeysService,
  runApiKeyActionService,
} from "../store/thunks/free-api-thunks";
import { PlaygroundResult, freeApiOrigin, sendPlaygroundRequest } from "../services/free-api.service";
import { Translate, button, downloadText, expiryNotice, input, panel, remaining } from "./ui";

const megabytes = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

export default function DashboardPanel({ t, apiKey }: { t: Translate; apiKey: string }) {
  const dispatch = useAppDispatch();
  const { keys, usage, statistics } = useAppSelector((s) => s.freeApi);
  const [keyId, setKeyId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [resource, setResource] = useState("ecommerce/products");
  const [recordId, setRecordId] = useState("1");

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
    if (selected === null || !confirm(t("Reset all personal data of this key?", "កំណត់ទិន្នន័យទាំងអស់ឡើងវិញ?"))) return;
    try {
      await dispatch(runApiKeyActionService({ id: selected, action: "reset" })).unwrap();
      dispatch(fetchApiKeyUsageService(selected));
      setMessage(t("Data reset", "បានកំណត់ឡើងវិញ"));
    } catch (e) {
      setMessage(String(e));
    }
  }

  /** Runs a sandbox call with the key typed in the playground (the key list never holds secrets). */
  async function sandboxCall(method: "GET" | "POST", path: string, body?: unknown): Promise<PlaygroundResult | null> {
    if (!apiKey) {
      setMessage(t("Enter your API key in the playground first.", "សូមបញ្ចូលសោ API ក្នុងកន្លែងសាកល្បងជាមុន។"));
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
    if (!/^[1-9]\d*$/.test(recordId)) return setMessage("Invalid ID");
    const answer = await sandboxCall("POST", "/api/v1/sandbox/restore", { resource, id: Number(recordId) });
    if (answer) setMessage(answer.status === 200 ? t("Default record restored", "បានស្តារកំណត់ត្រាដើម") : `${answer.status}`);
  }

  async function exportData() {
    const answer = await sandboxCall("GET", "/api/v1/sandbox/export");
    if (answer?.status === 200) downloadText("sandbox-export.json", answer.text);
    else if (answer) setMessage(`${answer.status}`);
  }

  const max = Math.max(1, ...(statistics?.daily.map((d) => d.count) ?? [1]));
  return (
    <section className="space-y-4">
      <p role="status">{message}</p>
      {keys.length === 0 ? (
        <p className={panel}>{t("Create an API key first.", "សូមបង្កើតសោ API មុន។")}</p>
      ) : (
        <>
          <select className={input} aria-label="API key" value={selected ?? ""} onChange={(e) => setKeyId(Number(e.target.value))}>
            {keys.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} · {k.maskedKey}
              </option>
            ))}
          </select>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [t("Total requests", "សំណើសរុប"), statistics?.totalRequests],
              [t("Today", "ថ្ងៃនេះ"), statistics?.requestsToday],
              [t("Successful", "ជោគជ័យ"), statistics?.successful],
              [t("Failed", "បរាជ័យ"), statistics?.failed],
              [t("Average response", "ពេលឆ្លើយមធ្យម"), statistics ? `${statistics.averageResponseMs} ms` : undefined],
              [t("Personal records", "កំណត់ត្រាផ្ទាល់ខ្លួន"), usage ? `${usage.records} / ${usage.maxRecords}` : undefined],
              [t("Upload storage", "ទំហំរក្សាទុក"), usage ? `${megabytes(usage.uploadBytes)} / ${megabytes(usage.maxUploadBytes)}` : undefined],
              [t("Time left", "ពេលនៅសល់"), usage ? remaining(usage.remainingHours) : undefined],
            ].map(([label, value]) => (
              <div className={panel} key={String(label)}>
                <p className="text-sm">{label}</p>
                <strong className="text-2xl">{value ?? "–"}</strong>
              </div>
            ))}
          </div>
          {statistics && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className={panel}>
                <h3>{t("Daily requests", "សំណើប្រចាំថ្ងៃ")}</h3>
                {statistics.daily.map((d) => (
                  <div key={d.date} className="flex items-center gap-2 text-xs">
                    <span className="w-24">{d.date}</span>
                    <span className="h-3 rounded bg-primary" style={{ width: `${(d.count / max) * 100}%` }} />
                    <span>{d.count}</span>
                  </div>
                ))}
              </div>
              <div className={panel}>
                <h3>{t("Most used endpoints", "API ដែលប្រើច្រើនបំផុត")}</h3>
                {statistics.topEndpoints.map((e) => (
                  <p key={e.endpoint} className="break-all text-xs">
                    {e.count} · {e.endpoint}
                  </p>
                ))}
                <h3>{t("Methods", "វិធីសាស្ត្រ")}</h3>
                <p className="text-xs">
                  {Object.entries(statistics.methods)
                    .map(([m, n]) => `${m} ${n}`)
                    .join(" · ")}
                </p>
                <h3>{t("Status codes", "កូដស្ថានភាព")}</h3>
                <p className="text-xs">
                  {Object.entries(statistics.statuses)
                    .map(([s, n]) => `${s}: ${n}`)
                    .join(" · ")}
                </p>
              </div>
            </div>
          )}
          {keys.find((k) => k.id === selected)?.expiryWarning && (
            <p role="alert" className="font-semibold text-orange-600">
              {expiryNotice(keys.find((k) => k.id === selected)?.expiryWarning, t)}
            </p>
          )}
          <div className={panel}>
            <h3>{t("Restore a default record", "ស្តារកំណត់ត្រាដើម")}</h3>
            <div className="flex flex-wrap gap-2">
              <input className={input} aria-label="Resource" value={resource} onChange={(e) => setResource(e.target.value)} />
              <input className={input} aria-label="Record ID" value={recordId} onChange={(e) => setRecordId(e.target.value)} />
              <button className={button} onClick={restore}>
                {t("Restore", "ស្តារ")}
              </button>
              <button className={button} onClick={exportData}>
                {t("Export my data", "នាំចេញទិន្នន័យ")}
              </button>
            </div>
          </div>
          <button className={button} onClick={resetData}>
            {t("Reset all sandbox data", "កំណត់ទិន្នន័យឡើងវិញ")}
          </button>
        </>
      )}
    </section>
  );
}
