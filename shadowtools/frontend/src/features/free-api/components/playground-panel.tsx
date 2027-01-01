"use client";

/* Free API request/response panel for one endpoint. Send runs the real request; responses show as JSON, raw, headers or table.
 * The Request tab holds every input, grouped by where it goes; the Code tab shows the same request as cURL. */
import { copyText } from "@/components/shared/common/copy-text";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Copy, Maximize2, Send, Terminal } from "lucide-react";
import {
  AppBadge,
  AppButton,
  AppCard,
  AppInput,
  AppSelect,
  AppTabPanels,
  AppTabs,
  AppDialogTitle,
  AppDialogContent,
  AppDialog,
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
import { buildCurl, downloadText, formatJson, freeApiLabel, httpStatusColor, methodBadgeColors, panel, sampleFrom } from "./ui";

interface Props {
  op: Operation;
  /** Docs mode shows the request without a Send button. */
  docs: boolean;
  apiKey: string;
  onApiKey: (value: string) => void;
  /** The page already has one API key field. */
  hideKey?: boolean;
}

const VIEWS = ["json", "raw", "headers", "table"] as const;

type Part = "path" | "query" | "headers" | "body";
const TABS = ["request", "code"] as const;
type Tab = (typeof TABS)[number];

const inputGrid = "grid grid-cols-1 gap-3 sm:grid-cols-2";

/** Request form plus response viewer (only the read-only request in docs mode). */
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
  const [zoom, setZoom] = useState(false);
  const [tab, setTab] = useState<Tab>("request");
  const tabsId = useId();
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

  /** Only what applies to this call; account calls take their token from the sign-in, not from a field. */
  const hasHeaders = !docs && !accountOnly;
  const hasBody = sendsJson || op.upload;
  // headers lead: the token is set once and applies to whatever is filled in below it
  const parts: Part[] = [
    ...(hasHeaders ? ["headers" as const] : []),
    ...(op.path.includes("{id}") ? ["path" as const] : []),
    ...(op.query.length ? ["query" as const] : []),
    ...(hasBody ? ["body" as const] : []),
  ];
  const fullUrl = () => new URL(url, window.location.origin).href;
  const prettyBody = () => {
    try {
      return formatJson(JSON.parse(body));
    } catch {
      return body; // shown as typed until it is valid JSON
    }
  };

  /** The request exactly as the fields stand; the signed-in account's own token is never copied. */
  function curlCommand() {
    const headers: [string, string][] = [];
    if (!accountOnly && apiKey) headers.push(["X-API-Key", apiKey]);
    if (!accountOnly && token) headers.push(["Authorization", `Bearer ${token}`]);
    if (sendsJson) headers.push(["Content-Type", "application/json"]);
    const field = path.endsWith("multiple") ? "files" : "file";
    return buildCurl({
      method: op.method,
      url: fullUrl(),
      headers,
      body: sendsJson ? prettyBody() : undefined,
      files: op.upload ? Array.from(files ?? [], (file) => `${field}=@${file.name}`) : [],
    });
  }

  const copyCurl = () => void copyText(curlCommand(), { announce: true });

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
  /** The response, shared by the card beside the request and the full-screen view. */
  const responseContent = (zoomed: boolean) => (
    <>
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
                <div className={cn("overflow-auto text-xs", zoomed ? "min-h-0 flex-1 rounded-xl border border-border bg-muted/30 p-3" : "max-h-[60vh]")}>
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
                    <AppButton
                      variant="outline"
                      size="sm"
                      leftIcon={<Copy />}
                      onClick={() => void copyText(result.text, { announce: true })}
                    >
                      {t("freeApi.playground.copyResponse")}
                    </AppButton>
                    <AppButton variant="outline" size="sm" onClick={() => downloadText("response.json", result.text)}>
                      {t("freeApi.common.download")}
                    </AppButton>
                  </div>
                )}
              </>
            )}
    </>
  );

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
        <AppButton variant="outline" leftIcon={<Terminal />} onClick={copyCurl}>
          {t("freeApi.playground.copyCurl")}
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
      <div className={cn("grid items-start gap-4", !docs && "xl:grid-cols-2")}>
        <AppCard className={panel}>
          <AppTabs<Tab>
            look="segmented"
            panelIdPrefix={tabsId}
            aria-label={t("freeApi.playground.partsLabel")}
            className="max-w-full overflow-x-auto"
            tabClassName="whitespace-nowrap"
            value={tab}
            onValueChange={setTab}
            items={TABS.map((value) => ({ value, label: t(`freeApi.playground.${value}`) }))}
          />
          <AppTabPanels idPrefix={tabsId} values={TABS} activeValue={tab} className="space-y-4">
            {tab === "request" ? (
              <>
                {!parts.length && <p className="text-xs text-muted-foreground">{t("freeApi.playground.noInputs")}</p>}
                {parts.map((value) => (
                  <section key={value} className="space-y-2">
                    <h3 className="text-sm font-semibold">{t(`freeApi.playground.tabs.${value}`)}</h3>
                    <p className="text-xs text-muted-foreground">
                      {t(`freeApi.playground.sentIn.${value === "body" && op.upload ? "upload" : value}`)}
                    </p>
                    {value === "path" && (
                      <div className={inputGrid}>
                        <label className="block space-y-1 text-sm">
                          {t("freeApi.playground.idLabel")}
                          <AppInput value={id} readOnly={docs} onChange={(e) => setId(e.target.value)} />
                        </label>
                      </div>
                    )}
                    {value === "query" && (
                      <div className={inputGrid}>
                        {op.query.map((k) => (
                          <label key={k} className="block min-w-0 space-y-1 font-mono text-xs">
                            {k}
                            <AppInput
                              value={params[k] || ""}
                              readOnly={docs}
                              onChange={(e) => setParams({ ...params, [k]: e.target.value })}
                            />
                          </label>
                        ))}
                      </div>
                    )}
                    {value === "headers" && (
                      <div className={inputGrid}>
                        {!hideKey && (
                          <label className="block min-w-0 space-y-1 text-sm">
                            {apiKey ? t("freeApi.playground.personal") : t("freeApi.playground.guest")}
                            <AppInput
                              type="password"
                              autoComplete="off"
                              value={apiKey}
                              placeholder={t("freeApi.playground.apiKeyPlaceholder")}
                              aria-label={t("freeApi.playground.apiKeyLabel")}
                              onChange={(e) => onApiKey(e.target.value)}
                            />
                          </label>
                        )}
                        <label className="block min-w-0 space-y-1 text-sm">
                          {t("freeApi.playground.tokenLabel")}
                          <AppInput
                            type="password"
                            autoComplete="off"
                            value={token}
                            placeholder={t("freeApi.playground.tokenPlaceholder")}
                            onChange={(e) => setToken(e.target.value)}
                          />
                        </label>
                      </div>
                    )}
                    {value === "body" && sendsJson && (
                      <>
                        <AppTextarea
                          aria-label={t("freeApi.playground.bodyLabel")}
                          className="min-h-56 font-mono text-sm"
                          readOnly={docs}
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                        />
                        <div className="flex flex-wrap gap-2">
                          <AppButton
                            variant="outline"
                            size="sm"
                            leftIcon={<Copy />}
                            onClick={() => void copyText(body, { announce: true })}
                          >
                            {t("freeApi.playground.copyBody")}
                          </AppButton>
                          {!docs && (
                            <>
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
                            </>
                          )}
                        </div>
                      </>
                    )}
                    {value === "body" && op.upload && (
                      <>
                        <AppInput
                          type="file"
                          aria-label={freeApiLabel(t, "uploadImagesLabel")}
                          accept="image/png,image/jpeg"
                          multiple={path.endsWith("multiple")}
                          onChange={(e) => setFiles(e.target.files)}
                        />
                        {/* the file field empties when the Request tab is left, so the chosen files are named here */}
                        {!!files?.length && <p className="break-all text-xs">{Array.from(files, (file) => file.name).join(", ")}</p>}
                      </>
                    )}
                  </section>
                ))}
              </>
            ) : (
              <>
                {[
                  { label: t("freeApi.playground.copyUrl"), text: fullUrl() },
                  ...(sendsJson ? [{ label: t("freeApi.playground.copyBody"), text: prettyBody() }] : []),
                ].map((block) => (
                  <div key={block.label} className="space-y-2">
                    <pre className="whitespace-pre-wrap break-all rounded-xl border border-border bg-muted/30 p-3 font-mono text-xs">{block.text}</pre>
                    <AppButton variant="outline" size="sm" leftIcon={<Copy />} onClick={() => void copyText(block.text, { announce: true })}>
                      {block.label}
                    </AppButton>
                  </div>
                ))}
              </>
            )}
          </AppTabPanels>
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
        {!docs && (
          <AppCard className={`${panel} resize overflow-auto`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t("freeApi.playground.response")}</h3>
              <AppButton variant="outline" size="sm" leftIcon={<Maximize2 />} disabled={!result} onClick={() => setZoom(true)}>
                {t("freeApi.playground.zoom")}
              </AppButton>
            </div>
            <AppDialog open={zoom} onOpenChange={setZoom}>
              <AppDialogContent aria-describedby={undefined} className="flex h-[95dvh] w-[96vw] max-w-none flex-col gap-3 overflow-hidden sm:max-w-none">
                <AppDialogTitle className="text-sm font-semibold">{t("freeApi.playground.response")}</AppDialogTitle>
                {zoom && responseContent(true)}
              </AppDialogContent>
            </AppDialog>
            {responseContent(false)}
          </AppCard>
        )}
      </div>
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
