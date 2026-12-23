"use client";

/**
 * Free API - the request/response panel for one endpoint.
 * Every Send runs the real request; nothing is faked. Responses can be viewed as JSON, raw text,
 * headers or a table, and images or videos play inline.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getToken } from "@/utils/local-storage/token";
import { useAppDispatch } from "@/redux/store";
import { Operation } from "../store/models/free-api-models";
import { addHistory } from "../store/slice/free-api-slice";
import { PlaygroundResult, freeApiOrigin, platformOrigin, sendPlaygroundRequest } from "../services/free-api.service";
import { Translate, button, downloadText, formatJson, input, methodColors, panel, primary, sampleFrom } from "./ui";
import DocsSnippets from "./docs-snippets";

interface Props {
  op: Operation;
  /** Docs mode shows the request and code samples without a Send button. */
  docs: boolean;
  apiKey: string;
  onApiKey: (value: string) => void;
  t: Translate;
}

const VIEWS = ["JSON", "Raw", "Headers", "Table"] as const;

export default function PlaygroundPanel({ op, docs, apiKey, onApiKey, t }: Props) {
  const dispatch = useAppDispatch();
  const [id, setId] = useState("1");
  const [params, setParams] = useState<Record<string, string>>({});
  const [body, setBody] = useState(formatJson(op.example));
  const [token, setToken] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [result, setResult] = useState<PlaygroundResult | null>(null);
  const [message, setMessage] = useState("");
  const [view, setView] = useState<(typeof VIEWS)[number]>("JSON");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(
    () => () => {
      if (result?.mediaUrl) URL.revokeObjectURL(result.mediaUrl);
    },
    [result],
  );

  /** API key management lives on the platform and needs the signed-in account, not an API key. */
  const accountOnly = op.path.startsWith("/api/v1/api-keys");
  const path = op.path.replace("{id}", /^\d+$/.test(id) ? id : "0");
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  const url = (accountOnly ? platformOrigin : freeApiOrigin) + path + (query ? `?${query}` : "");
  const sendsJson = ["POST", "PUT", "PATCH"].includes(op.method) && !op.upload;

  let parsed: unknown;
  try {
    parsed = JSON.parse(result?.text ?? "");
  } catch {
    /* not JSON */
  }
  const rows: Record<string, unknown>[] =
    parsed && typeof parsed === "object" && "data" in parsed && Array.isArray(parsed.data) ? parsed.data : [];

  async function send() {
    if (busy) return;
    if (op.method === "DELETE" && !confirm(t("Delete this record?", "លុបទិន្នន័យនេះ?"))) return;
    setBusy(true);
    setMessage("…");
    setResult(null);
    abort.current = new AbortController();
    try {
      if (op.path.includes("{id}") && !/^[1-9]\d*$/.test(id)) throw Error("Invalid ID");
      let bearer = token;
      if (accountOnly) {
        bearer = getToken() ?? "";
        if (!bearer) throw Error("Sign in");
      }
      if (op.upload && !files?.length) throw Error("Choose a PNG or JPEG");
      const answer = await sendPlaygroundRequest({
        op,
        url,
        apiKey: accountOnly ? "" : apiKey,
        practiceToken: bearer,
        body: sendsJson ? body : undefined,
        files: op.upload ? Array.from(files ?? []) : undefined,
        signal: abort.current.signal,
      });
      setResult(answer);
      setMessage(`${answer.status} · ${answer.millis} ms · ${answer.size} B`);
      // The key itself is never stored: only the method, route and outcome.
      dispatch(
        addHistory({
          id: crypto.randomUUID(),
          method: op.method,
          url: op.path,
          status: answer.status,
          millis: answer.millis,
          at: new Date().toISOString(),
        }),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unavailable");
    } finally {
      setBusy(false);
    }
  }

  /** Fills the body with new sample values shaped like the example. */
  function generate() {
    setBody(formatJson(sampleFrom(op.example)));
  }

  /** Fetches the real record from the API (GET) and puts it in the body to edit. */
  async function loadExisting() {
    if (busy) return;
    setBusy(true);
    setMessage("…");
    try {
      if (!/^[1-9]\d*$/.test(id)) throw Error("Invalid ID");
      const answer = await sendPlaygroundRequest({ op: { ...op, method: "GET" }, url, apiKey, practiceToken: token });
      const record = JSON.parse(answer.text)?.data;
      if (answer.status !== 200 || !record) throw Error(`${answer.status}`);
      const { id: ignoredId, createdAt, updatedAt, ...editable } = record;
      void ignoredId;
      void createdAt;
      void updatedAt;
      setBody(formatJson(editable));
      setMessage(t("Record loaded", "បានទាញកំណត់ត្រា"));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unavailable");
    } finally {
      setBusy(false);
    }
  }

  // Ctrl or Cmd + Enter sends the request; Escape cancels it
  useEffect(() => {
    if (docs) return;
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        void send();
      }
      if (event.key === "Escape") abort.current?.abort();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function reset() {
    setParams({});
    setBody(formatJson(op.example));
    setId("1");
    setResult(null);
    setMessage("");
    setToken("");
  }

  const mediaIsVideo = /(stream|video|trailer)$/.test(path);
  return (
    <div className="space-y-4">
      <h2 className="break-all font-mono">
        <b className={methodColors[op.method]}>{op.method}</b> {url}
      </h2>
      <button className={button} onClick={() => navigator.clipboard.writeText(url)}>
        {t("Copy URL", "ចម្លង URL")}
      </button>
      <p>{op.description}</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className={panel}>
          {!docs && !accountOnly && (
            <>
              <strong>{apiKey ? t("Personal sandbox", "ទិន្នន័យផ្ទាល់ខ្លួន") : t("Guest mode", "ភ្ញៀវ")}</strong>
              <input
                type="password"
                autoComplete="off"
                className={input}
                value={apiKey}
                placeholder="X-API-Key"
                aria-label="API key"
                onChange={(e) => onApiKey(e.target.value)}
              />
              <input
                type="password"
                autoComplete="off"
                className={input}
                value={token}
                placeholder="Practice bearer token"
                aria-label="Practice token"
                onChange={(e) => setToken(e.target.value)}
              />
            </>
          )}
          {op.path.includes("{id}") && (
            <label>
              ID *<input className={input} value={id} onChange={(e) => setId(e.target.value)} />
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            {op.query.map((k) => (
              <label key={k} className="text-xs">
                {k}
                <input className={input} value={params[k] || ""} onChange={(e) => setParams({ ...params, [k]: e.target.value })} />
              </label>
            ))}
          </div>
          {sendsJson && (
            <>
              <textarea
                aria-label="Request JSON"
                className={`${input} min-h-56 font-mono text-sm`}
                readOnly={docs}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              {!docs && (
                <div className="flex flex-wrap gap-2">
                  <button className={button} onClick={generate}>
                    {t("Generate sample data", "បង្កើតទិន្នន័យគំរូ")}
                  </button>
                  {op.path.includes("{id}") && ["PUT", "PATCH"].includes(op.method) && (
                    <button className={button} disabled={busy} onClick={loadExisting}>
                      {t("Load existing record", "ទាញកំណត់ត្រាដែលមាន")}
                    </button>
                  )}
                  <button className={button} onClick={() => setBody(formatJson(op.example))}>
                    {t("Reset example", "ឧទាហរណ៍ដើម")}
                  </button>
                </div>
              )}
            </>
          )}
          {op.upload && (
            <input
              type="file"
              accept="image/png,image/jpeg"
              multiple={path.endsWith("multiple")}
              onChange={(e) => setFiles(e.target.files)}
            />
          )}
          {docs ? (
            <Link className={primary} href={`/free-api/playground?op=${op.id}`}>
              {t("Try API", "សាកល្បង API")}
            </Link>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} className={primary} onClick={send}>
                {t("Send", "ផ្ញើ")}
              </button>
              {busy && (
                <button className={button} onClick={() => abort.current?.abort()}>
                  {t("Cancel", "បោះបង់")}
                </button>
              )}
              <button className={button} onClick={reset}>
                {t("Reset", "កំណត់ឡើងវិញ")}
              </button>
              <span className="self-center text-xs">{t("Ctrl+Enter to send, Esc to cancel", "Ctrl+Enter ដើម្បីផ្ញើ, Esc ដើម្បីបោះបង់")}</span>
            </div>
          )}
        </div>
        {docs ? (
          <DocsSnippets op={op} url={url} json={sendsJson} t={t} />
        ) : (
          <div className={`${panel} resize overflow-auto`}>
            <p role="status">{message || t("Ready to send", "រួចរាល់")}</p>
            {result?.mediaUrl && mediaIsVideo && <video src={result.mediaUrl} controls />}
            {/* a blob: URL cannot go through next/image */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {result?.mediaUrl && !mediaIsVideo && <img src={result.mediaUrl} alt="API response" />}
            {result && !result.mediaUrl && (
              <>
                <select
                  className={input}
                  aria-label="View"
                  value={view}
                  onChange={(e) => setView(e.target.value as (typeof VIEWS)[number])}
                >
                  {VIEWS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <div className="max-h-[60vh] overflow-auto text-xs">
                  {view === "Table" && rows.length ? (
                    <table>
                      <thead>
                        <tr>
                          {Object.keys(rows[0]).map((k) => (
                            <th key={k}>{k}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) => (
                          <tr key={i}>
                            {Object.keys(rows[0]).map((k) => (
                              <td className="p-2" key={k}>
                                {typeof row[k] === "object" ? JSON.stringify(row[k]) : String(row[k] ?? "")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <pre>
                      {view === "Headers" ? formatJson(result.headers) : view === "JSON" && parsed ? formatJson(parsed) : result.text}
                    </pre>
                  )}
                </div>
                {!accountOnly && !path.includes("/auth/") && (
                  <>
                    <button className={button} onClick={() => navigator.clipboard.writeText(result.text)}>
                      {t("Copy", "ចម្លង")}
                    </button>
                    <button className={button} onClick={() => downloadText("response.json", result.text)}>
                      {t("Download", "ទាញយក")}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
