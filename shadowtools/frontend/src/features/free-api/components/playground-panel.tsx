"use client";

/* Free API request/response panel for one endpoint. Send runs the real request; responses show as JSON, raw, headers or table. */
import { copyText } from "@/components/shared/common/copy-text";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Copy, Send } from "lucide-react";
import {
  AppBadge,
  AppButton,
  AppCard,
  AppInput,
  AppSelect,
  AppTextarea,
  AppImage,
  AppTable,
  AppTableBody,
  AppTableCell,
  AppTableHead,
  AppTableHeaderCell,
  AppTableRow,
} from "@/components/custom";
import { ConfirmModal } from "@/components/shared/modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { getToken } from "@/utils/local-storage/token";
import { useAppDispatch } from "@/redux/store";
import { Operation } from "../store/models/free-api-models";
import { addHistory } from "../store/slice/free-api-slice";
import { PlaygroundResult, freeApiOrigin, platformOrigin, sendPlaygroundRequest } from "../services/free-api.service";
import { downloadText, formatJson, freeApiLabel, httpStatusColor, methodBadgeColors, panel, sampleFrom } from "./ui";
import DocsSnippets from "./docs-snippets";

interface Props {
  op: Operation;
  /** Docs mode shows the request and code samples without a Send button. */
  docs: boolean;
  apiKey: string;
  onApiKey: (value: string) => void;
  /** The page already has one API key field. */
  hideKey?: boolean;
}

const VIEWS = ["json", "raw", "headers", "table"] as const;

/** Request form plus response viewer (or code samples in docs mode). */
export default function PlaygroundPanel({ op, docs, apiKey, onApiKey, hideKey = false }: Props) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const [id, setId] = useState("1");
  const [params, setParams] = useState<Record<string, string>>({});
  const [body, setBody] = useState(formatJson(op.example));
  const [token, setToken] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [result, setResult] = useState<PlaygroundResult | null>(null);
  const [message, setMessage] = useState("");
  const [view, setView] = useState<(typeof VIEWS)[number]>("json");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(
    () => () => {
      if (result?.mediaUrl) URL.revokeObjectURL(result.mediaUrl);
    },
    [result],
  );

  /** Our own validation errors keep their text; anything else goes through the shared friendly message. */
  const describe = (e: unknown) => {
    if (e instanceof SyntaxError) return freeApiLabel(t, "invalidJson");
    if (e instanceof Error && e.name === "CanceledError") return freeApiLabel(t, "requestCancelled");
    return e instanceof Error && e.name === "Error" ? e.message : getErrorMessage(e, t("freeApi.common.unavailable"));
  };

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

  async function send(confirmed = false) {
    if (busy) return;
    if (op.method === "DELETE" && !confirmed) return setConfirmDelete(true);
    setBusy(true);
    setMessage("…");
    setResult(null);
    abort.current = new AbortController();
    try {
      if (op.path.includes("{id}") && !/^[1-9]\d*$/.test(id)) throw Error(t("freeApi.common.invalidId"));
      let bearer = token;
      if (accountOnly) {
        bearer = getToken() ?? "";
        if (!bearer) throw Error(t("freeApi.playground.needSignIn"));
      }
      if (op.upload && !files?.length) throw Error(t("freeApi.playground.needImage"));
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
      setMessage(describe(e));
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
      if (!/^[1-9]\d*$/.test(id)) throw Error(t("freeApi.common.invalidId"));
      const answer = await sendPlaygroundRequest({ op: { ...op, method: "GET" }, url, apiKey, practiceToken: token });
      const record = JSON.parse(answer.text)?.data;
      if (answer.status !== 200 || !record) throw Error(`${answer.status}`);
      const { id: ignoredId, createdAt, updatedAt, ...editable } = record;
      void ignoredId;
      void createdAt;
      void updatedAt;
      setBody(formatJson(editable));
      setMessage(t("freeApi.playground.recordLoaded"));
    } catch (e) {
      setMessage(describe(e));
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
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex min-w-0 flex-1 basis-64 items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2 font-mono text-sm">
          <AppBadge variant="outline" className={cn("shrink-0 font-mono", methodBadgeColors[op.method])}>
            {op.method}
          </AppBadge>
          <span className="min-w-0 break-all">{url}</span>
        </h2>
        <AppButton variant="outline" leftIcon={<Copy />} onClick={() => void copyText(url, { announce: true })}>
          {t("freeApi.playground.copyUrl")}
        </AppButton>
        {!docs && (
          <AppButton leftIcon={<Send />} disabled={busy} title={t("freeApi.playground.hint")} onClick={() => send()}>
            {t("freeApi.playground.send")}
          </AppButton>
        )}
        {busy && (
          <AppButton variant="outline" onClick={() => abort.current?.abort()}>
            {t("freeApi.common.cancel")}
          </AppButton>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{op.description}</p>
      {accountOnly && <p className="text-xs text-muted-foreground">{freeApiLabel(t, "accountAuthNote")}</p>}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <AppCard className={panel}>
          {!docs && !accountOnly && !hideKey && (
            <>
              {!hideKey && (
                <>
                  <strong>{apiKey ? t("freeApi.playground.personal") : t("freeApi.playground.guest")}</strong>
                  <AppInput
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    placeholder={t("freeApi.playground.apiKeyPlaceholder")}
                    aria-label={t("freeApi.playground.apiKeyLabel")}
                    onChange={(e) => onApiKey(e.target.value)}
                  />
                </>
              )}
            </>
          )}
          {op.path.includes("{id}") && (
            <label className="block space-y-1 text-sm">
              {t("freeApi.playground.idLabel")}
              <AppInput value={id} onChange={(e) => setId(e.target.value)} />
            </label>
          )}
          {(op.query.length > 0 || (!docs && !accountOnly)) && (
            <details open className="group rounded-xl border border-border/60 px-3 py-2">
              <summary className="flex min-h-[var(--control-sm)] cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
                <span className="flex-1">{t("freeApi.playground.options")}</span>
              </summary>
              <div className="space-y-3 pt-2">
                {!docs && !accountOnly && (
              <AppInput
                type="password"
                autoComplete="off"
                value={token}
                placeholder={t("freeApi.playground.tokenPlaceholder")}
                aria-label={t("freeApi.playground.tokenLabel")}
                onChange={(e) => setToken(e.target.value)}
              />
                )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {op.query.map((k) => (
              <label key={k} className="space-y-1 text-xs">
                {k}
                <AppInput value={params[k] || ""} onChange={(e) => setParams({ ...params, [k]: e.target.value })} />
              </label>
            ))}
          </div>
              </div>
            </details>
          )}
          {sendsJson && (
            <>
              <AppTextarea
                aria-label={t("freeApi.playground.bodyLabel")}
                className="min-h-56 font-mono text-sm"
                readOnly={docs}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              {!docs && (
                <div className="flex flex-wrap gap-2">
                  <AppButton variant="outline" size="sm" onClick={generate}>
                    {t("freeApi.playground.generate")}
                  </AppButton>
                  {op.path.includes("{id}") && ["PUT", "PATCH"].includes(op.method) && (
                    <AppButton variant="outline" size="sm" disabled={busy} onClick={loadExisting}>
                      {t("freeApi.playground.loadExisting")}
                    </AppButton>
                  )}
                  <AppButton variant="outline" size="sm" onClick={() => setBody(formatJson(op.example))}>
                    {t("freeApi.playground.resetExample")}
                  </AppButton>
                </div>
              )}
            </>
          )}
          {op.upload && (
            <AppInput
              type="file"
              aria-label={freeApiLabel(t, "uploadImagesLabel")}
              accept="image/png,image/jpeg"
              multiple={path.endsWith("multiple")}
              onChange={(e) => setFiles(e.target.files)}
            />
          )}
          {docs ? (
            <AppButton asChild>
              <Link href={`/free-api/playground?op=${op.id}`}>{t("freeApi.overview.tryApi")}</Link>
            </AppButton>
          ) : (
            <AppButton variant="ghost" size="sm" onClick={reset}>
              {t("freeApi.playground.reset")}
            </AppButton>
          )}
        </AppCard>
        {docs ? (
          <DocsSnippets op={op} url={url} json={sendsJson} />
        ) : (
          <AppCard className={`${panel} resize overflow-auto`}>
            <p role="status" className={cn("break-words text-sm tabular-nums", result && httpStatusColor(result.status))}>
              {message || t("freeApi.playground.ready")}
            </p>
            {result?.mediaUrl && mediaIsVideo && <video src={result.mediaUrl} controls />}
            {/* a blob: URL cannot go through next/image */}
            {result?.mediaUrl && !mediaIsVideo && <AppImage local src={result.mediaUrl} alt={t("freeApi.playground.responseAlt")} />}
            {result && !result.mediaUrl && (
              <>
                <AppSelect
                  aria-label={t("freeApi.playground.viewLabel")}
                  className="w-full max-w-none"
                  value={view}
                  onValueChange={(v) => setView(v as (typeof VIEWS)[number])}
                  options={VIEWS.map((x) => ({ value: x, label: t(`freeApi.playground.views.${x}`) }))}
                />
                <div className="max-h-[60vh] overflow-auto text-xs">
                  {view === "table" && rows.length ? (
                    <AppTable>
                      <AppTableHead>
                        <AppTableRow>
                          {Object.keys(rows[0]).map((k) => (
                            <AppTableHeaderCell key={k}>{k}</AppTableHeaderCell>
                          ))}
                        </AppTableRow>
                      </AppTableHead>
                      <AppTableBody>
                        {rows.map((row, i) => (
                          <AppTableRow key={i}>
                            {Object.keys(rows[0]).map((k) => (
                              <AppTableCell className="p-2" key={k}>
                                {typeof row[k] === "object" ? JSON.stringify(row[k]) : String(row[k] ?? "")}
                              </AppTableCell>
                            ))}
                          </AppTableRow>
                        ))}
                      </AppTableBody>
                    </AppTable>
                  ) : (
                    <pre>
                      {view === "headers" ? formatJson(result.headers) : view === "json" && parsed ? formatJson(parsed) : result.text}
                    </pre>
                  )}
                </div>
                {!accountOnly && !path.includes("/auth/") && (
                  <div className="flex flex-wrap gap-2">
                    <AppButton variant="outline" size="sm" onClick={() => void copyText(result.text, { announce: true })}>
                      {t("freeApi.common.copy")}
                    </AppButton>
                    <AppButton variant="outline" size="sm" onClick={() => downloadText("response.json", result.text)}>
                      {t("freeApi.common.download")}
                    </AppButton>
                  </div>
                )}
              </>
            )}
          </AppCard>
        )}
      </div>
      {!docs && (
        <details open>
          <summary className="cursor-pointer text-sm font-medium">{t("freeApi.playground.codeSamples")}</summary>
          <div className="mt-3">
            <DocsSnippets op={op} url={url} json={sendsJson} />
          </div>
        </details>
      )}
      <ConfirmModal
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          await send(true);
        }}
        variant="danger"
        title={t("freeApi.playground.deleteTitle")}
        confirmLabel={t("freeApi.playground.deleteConfirm")}
        cancelLabel={t("freeApi.common.cancel")}
      />
    </div>
  );
}
