"use client";

/* Free API request/response panel for one endpoint. Send runs the real request; responses show as JSON, raw, headers or table.
 * The Request tab holds every input, grouped by where it goes; the Code tab shows its URL (with every filter) and JSON body. */
import { copyText } from "@/components/shared/common/copy-text";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import {
  ChevronDown,
  Copy,
  Download,
  FileDown,
  FileX2,
  Maximize2,
  RotateCcw,
  Send,
  SendHorizontal,
  Sparkles,
  Terminal,
  Undo2,
  X,
} from "lucide-react";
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
import { EmptyState } from "@/components/site/empty-state";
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

/** Layout follows the width of the panel or card, not of the screen: the endpoint list beside it can be resized. */
const container = "[container-type:inline-size]";
const inputGrid = "grid grid-cols-[minmax(0,1fr)] gap-2 [@container(min-width:24rem)]:grid-cols-2";
const queryGrid = "grid grid-cols-[minmax(0,1fr)] gap-2 [@container(min-width:16rem)]:grid-cols-2";
/** The filters most calls are narrowed by; the rest wait behind "More filters". */
const MAIN_PARAMS = ["search", "sort", "page", "size"];
/** Small controls; touch pointers keep their larger target from the shared components. */
const smallField = "h-[var(--control-sm)] rounded-[var(--r-control-sm)]";

/** Write calls whose server handler reads no request body, whatever the contract example holds. */
const NO_BODY =
  /\/(auth\/logout|sandbox\/reset(\/(ecommerce|movie))?|api-keys\/\{id\}\/(disable|enable|regenerate|reset|revoke)|ecommerce\/orders\/\{id\}\/cancel)$/;

/** Button text that narrow containers keep for screen readers only, leaving the icon. */
const label = (text: string) => <span className="sr-only [@container(min-width:36rem)]:not-sr-only">{text}</span>;

const smallEmpty = "gap-1.5 border-dashed bg-muted/20 py-3 [&>span]:h-9 [&>span]:w-9";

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
  const [allParams, setAllParams] = useState(false);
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
  // always four when the call has them (two full rows): the main ones, then its next filters
  const main = MAIN_PARAMS.filter((k) => (op.query as string[]).includes(k));
  const ordered = [...main, ...(op.query as string[]).filter((k) => !main.includes(k))];
  const shownFirst = ordered.slice(0, 4);
  // a filled filter stays visible, so nothing is sent from a field that is out of sight
  const queryFields = [...shownFirst, ...(op.query as string[]).filter((k) => !shownFirst.includes(k) && (allParams || params[k]))];
  const path = op.path.replace("{id}", /^\d+$/.test(id) ? id : "0");
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  const url = (accountOnly ? platformOrigin : freeApiOrigin) + path + (query ? `?${query}` : "");
  const writes = ["POST", "PUT", "PATCH"].includes(op.method);
  const noBody = writes && !op.upload && NO_BODY.test(op.path);
  const sendsJson = writes && !op.upload && !noBody;

  /** Only what applies to this call; account calls take their token from the sign-in, not from a field. */
  const hasHeaders = !docs && !accountOnly;
  const hasBody = sendsJson || op.upload || noBody;
  // headers lead: the token is set once and applies to whatever is filled in below it
  const parts: Part[] = [
    ...(hasHeaders ? ["headers" as const] : []),
    ...(op.path.includes("{id}") ? ["path" as const] : []),
    ...(op.query.length ? ["query" as const] : []),
    ...(hasBody ? ["body" as const] : []),
  ];
  const fullUrl = () => new URL(url, window.location.origin).href;
  /** Every filter the call takes, empty unless filled in, so a copied URL only needs its values typed. */
  const templateUrl = () => {
    const full = new URL(fullUrl());
    for (const k of ordered) full.searchParams.set(k, params[k] ?? "");
    return full.href;
  };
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
  const data = parsed && typeof parsed === "object" && "data" in parsed ? parsed.data : undefined;
  const noData =
    !!result && !result.mediaUrl && result.status < 300 && (!result.text.trim() || data === null || (Array.isArray(data) && !data.length));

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
      {result ? (
        <p role="status" className={cn("break-words text-xs tabular-nums", httpStatusColor(result.status))}>
          {message}
        </p>
      ) : (
        <div role="status">
          <EmptyState
            icon={<SendHorizontal className="size-5" aria-hidden="true" />}
            title={message || t("freeApi.playground.ready")}
            description={message ? undefined : t("freeApi.playground.readyHint")}
            className={smallEmpty}
          />
        </div>
      )}
      {noData && (
        <EmptyState
          icon={<FileX2 className="size-5" aria-hidden="true" />}
          title={t("freeApi.playground.noData")}
          description={result?.text.trim() ? t("freeApi.playground.noDataHint") : undefined}
          className={smallEmpty}
        />
      )}
      {result?.mediaUrl && mediaIsVideo && <video className="max-w-full" src={result.mediaUrl} controls />}
      {/* a blob: URL cannot go through next/image */}
      {result?.mediaUrl && !mediaIsVideo && <AppImage local src={result.mediaUrl} alt={t("freeApi.playground.responseAlt")} />}
      {result && !result.mediaUrl && !!result.text.trim() && (
        <>
          <AppSelect
            aria-label={t("freeApi.playground.viewLabel")}
            className="w-full max-w-none"
            size="sm"
            value={view}
            onValueChange={(v) => setView(v as (typeof VIEWS)[number])}
            options={VIEWS.map((x) => ({ value: x, label: t(`freeApi.playground.views.${x}`) }))}
          />
          <div
            tabIndex={0}
            role="region"
            aria-label={t("freeApi.playground.response")}
            className={cn(
              "overflow-auto text-xs",
              zoomed
                ? "min-h-0 flex-1 rounded-xl border border-border bg-muted/30 p-3"
                : "max-h-[max(18rem,calc(100dvh-var(--header-height)-14rem))]",
            )}
          >
            {view === "table" && rows.length ? (
              <AppTable>
                <AppTableHead>
                  <AppTableRow>
                    {Object.keys(rows[0]).map((k) => (
                      <AppTableHeaderCell key={k} scope="col">
                        {k}
                      </AppTableHeaderCell>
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
              <pre>{view === "headers" ? formatJson(result.headers) : view === "json" && parsed ? formatJson(parsed) : result.text}</pre>
            )}
          </div>
          {!accountOnly && !path.includes("/auth/") && (
            <div className="flex flex-wrap gap-2">
              <AppButton
                variant="outline"
                size="sm"
                leftIcon={<Copy />}
                title={t("freeApi.playground.copyResponse")}
                onClick={() => void copyText(result.text, { announce: true })}
              >
                {label(t("freeApi.playground.copyResponse"))}
              </AppButton>
              <AppButton
                variant="outline"
                size="sm"
                leftIcon={<Download />}
                title={t("freeApi.common.download")}
                onClick={() => downloadText("response.json", result.text)}
              >
                {label(t("freeApi.common.download"))}
              </AppButton>
            </div>
          )}
        </>
      )}
    </>
  );

  return (
    <div className={cn("min-w-0 space-y-3", container)}>
      {/* pinned under the app header while the panel scrolls */}
      <div className="sticky top-[var(--header-height)] z-10 flex flex-wrap items-center gap-1.5 bg-background py-1.5">
        <h2 className="flex min-w-0 flex-1 basis-64 items-center gap-2 rounded-xl border border-border bg-muted/30 px-2.5 py-1 font-mono text-xs">
          <AppBadge variant="outline" className={cn("shrink-0 font-mono", methodBadgeColors[op.method])}>
            {op.method}
          </AppBadge>
          <span className="line-clamp-2 min-w-0 break-all [@container(min-width:36rem)]:line-clamp-none" title={url}>
            {url}
          </span>
        </h2>
        <div className="ml-auto flex max-w-full flex-wrap justify-end gap-1.5">
          <AppButton
            variant="outline"
            size="sm"
            leftIcon={<Copy />}
            title={t("freeApi.playground.copyUrl")}
            onClick={() => void copyText(url, { announce: true })}
          >
            {label(t("freeApi.playground.copyUrl"))}
          </AppButton>
          <AppButton variant="outline" size="sm" leftIcon={<Terminal />} title={t("freeApi.playground.copyCurl")} onClick={copyCurl}>
            {label(t("freeApi.playground.copyCurl"))}
          </AppButton>
          {!docs && (
            <AppButton size="sm" leftIcon={<Send />} disabled={busy} title={t("freeApi.playground.hint")} onClick={() => send()}>
              {label(t("freeApi.playground.send"))}
            </AppButton>
          )}
          {busy && (
            <AppButton
              variant="outline"
              size="sm"
              leftIcon={<X />}
              title={t("freeApi.common.cancel")}
              onClick={() => abort.current?.abort()}
            >
              {label(t("freeApi.common.cancel"))}
            </AppButton>
          )}
        </div>
      </div>
      <p className="break-words text-xs text-muted-foreground">{op.description}</p>
      {accountOnly && <p className="text-xs text-muted-foreground">{freeApiLabel(t, "accountAuthNote")}</p>}
      {/* side by side only when request and response each get about 26rem */}
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] items-start gap-3",
          !docs && "[@container(min-width:40rem)]:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]",
        )}
      >
        <AppCard className={cn(panel, container)}>
          <AppTabs<Tab>
            look="segmented"
            panelIdPrefix={tabsId}
            aria-label={t("freeApi.playground.partsLabel")}
            className="max-w-full overflow-x-auto"
            tabClassName="h-[var(--control-sm)] whitespace-nowrap px-3 text-xs"
            value={tab}
            onValueChange={setTab}
            items={TABS.map((value) => ({ value, label: t(`freeApi.playground.${value}`) }))}
          />
          <AppTabPanels idPrefix={tabsId} values={TABS} activeValue={tab} className="space-y-3">
            {tab === "request" ? (
              <>
                {!parts.length && <EmptyState title={t("freeApi.playground.noInputs")} className={smallEmpty} />}
                {parts.map((value) => (
                  <section key={value} className="space-y-1.5">
                    {/* where these values are sent is a tooltip, to keep the form short */}
                    <h3
                      className="text-xs font-semibold"
                      title={
                        value === "body" && noBody
                          ? undefined
                          : t(`freeApi.playground.sentIn.${value === "body" && op.upload ? "upload" : value}`)
                      }
                    >
                      {t(`freeApi.playground.tabs.${value}`)}
                    </h3>
                    {value === "body" && noBody && <EmptyState title={t("freeApi.playground.noBody")} className={smallEmpty} />}
                    {value === "path" && (
                      <div className={inputGrid}>
                        <label className="block space-y-1 text-xs">
                          {t("freeApi.playground.idLabel")}
                          <AppInput className={smallField} value={id} readOnly={docs} onChange={(e) => setId(e.target.value)} />
                        </label>
                      </div>
                    )}
                    {value === "query" && (
                      <div className={queryGrid}>
                        {queryFields.map((k) => (
                          <label key={k} className="block min-w-0 space-y-0.5 font-mono text-xs">
                            <span className="block truncate" title={k}>
                              {k}
                            </span>
                            <AppInput
                              className={smallField}
                              value={params[k] || ""}
                              readOnly={docs}
                              onChange={(e) => setParams({ ...params, [k]: e.target.value })}
                            />
                          </label>
                        ))}
                        {op.query.length > shownFirst.length && (
                          <AppButton
                            variant="outline"
                            size="sm"
                            className="col-span-full w-full justify-center gap-2 border-dashed text-muted-foreground hover:text-foreground"
                            aria-expanded={allParams}
                            onClick={() => setAllParams((open) => !open)}
                          >
                            <ChevronDown className={cn("size-4 transition-transform", allParams && "rotate-180")} aria-hidden="true" />
                            {allParams ? t("freeApi.playground.fewerFilters") : t("freeApi.playground.moreFilters")}
                            {!allParams && (
                              <AppBadge soft className="tabular-nums">
                                {op.query.length - queryFields.length}
                              </AppBadge>
                            )}
                          </AppButton>
                        )}
                      </div>
                    )}
                    {value === "headers" && (
                      <div className={hideKey ? "grid grid-cols-[minmax(0,1fr)]" : inputGrid}>
                        {!hideKey && (
                          <label className="block min-w-0 space-y-1 text-xs">
                            {apiKey ? t("freeApi.playground.personal") : t("freeApi.playground.guest")}
                            <AppInput
                              className={smallField}
                              type="password"
                              autoComplete="off"
                              value={apiKey}
                              placeholder={t("freeApi.playground.apiKeyPlaceholder")}
                              aria-label={t("freeApi.playground.apiKeyLabel")}
                              onChange={(e) => onApiKey(e.target.value)}
                            />
                          </label>
                        )}
                        <label className="block min-w-0 space-y-1 text-xs">
                          {t("freeApi.playground.tokenLabel")}
                          <AppInput
                            className={smallField}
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
                          className="min-h-40 font-mono md:text-xs"
                          readOnly={docs}
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                        />
                        <div className="flex flex-wrap gap-2">
                          <AppButton
                            variant="outline"
                            size="sm"
                            leftIcon={<Copy />}
                            title={t("freeApi.playground.copyBody")}
                            onClick={() => void copyText(body, { announce: true })}
                          >
                            {label(t("freeApi.playground.copyBody"))}
                          </AppButton>
                          {!docs && (
                            <>
                              <AppButton
                                variant="outline"
                                size="sm"
                                leftIcon={<Sparkles />}
                                title={t("freeApi.playground.generate")}
                                onClick={generate}
                              >
                                {label(t("freeApi.playground.generate"))}
                              </AppButton>
                              {op.path.includes("{id}") && ["PUT", "PATCH"].includes(op.method) && (
                                <AppButton
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<FileDown />}
                                  title={t("freeApi.playground.loadExisting")}
                                  disabled={busy}
                                  onClick={loadExisting}
                                >
                                  {label(t("freeApi.playground.loadExisting"))}
                                </AppButton>
                              )}
                              <AppButton
                                variant="outline"
                                size="sm"
                                leftIcon={<Undo2 />}
                                title={t("freeApi.playground.resetExample")}
                                onClick={() => setBody(formatJson(op.example))}
                              >
                                {label(t("freeApi.playground.resetExample"))}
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
                  { label: t("freeApi.playground.copyUrl"), text: templateUrl() },
                  ...(sendsJson ? [{ label: t("freeApi.playground.copyBody"), text: prettyBody() }] : []),
                ].map((block) => (
                  <div key={block.label} className="space-y-2">
                    <pre className="whitespace-pre-wrap break-all rounded-xl border border-border bg-muted/30 p-3 font-mono text-xs">
                      {block.text}
                    </pre>
                    <AppButton
                      variant="outline"
                      size="sm"
                      leftIcon={<Copy />}
                      title={block.label}
                      onClick={() => void copyText(block.text, { announce: true })}
                    >
                      {label(block.label)}
                    </AppButton>
                  </div>
                ))}
                {noBody && <EmptyState title={t("freeApi.playground.noBody")} className={smallEmpty} />}
              </>
            )}
          </AppTabPanels>
          {docs ? (
            <AppButton asChild>
              <Link href={`/free-api/playground?op=${op.id}`}>{t("freeApi.overview.tryApi")}</Link>
            </AppButton>
          ) : (
            <AppButton variant="ghost" size="sm" leftIcon={<RotateCcw />} title={t("freeApi.playground.reset")} onClick={reset}>
              {label(t("freeApi.playground.reset"))}
            </AppButton>
          )}
        </AppCard>
        {!docs && (
          <AppCard className={cn(panel, container)}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold">{t("freeApi.playground.response")}</h3>
              <AppButton
                variant="outline"
                size="sm"
                leftIcon={<Maximize2 />}
                title={t("freeApi.playground.zoom")}
                disabled={!result}
                onClick={() => setZoom(true)}
              >
                {label(t("freeApi.playground.zoom"))}
              </AppButton>
            </div>
            <AppDialog open={zoom} onOpenChange={setZoom}>
              <AppDialogContent
                aria-describedby={undefined}
                className={cn("flex h-[95dvh] w-[96vw] max-w-none flex-col gap-3 overflow-hidden sm:max-w-none", container)}
              >
                <AppDialogTitle className="flex min-h-[var(--control-md)] items-center pr-12 text-sm font-semibold">
                  {t("freeApi.playground.response")}
                </AppDialogTitle>
                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto">{zoom && responseContent(true)}</div>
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
