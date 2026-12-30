"use client";

/* Panels for the security tools. Secrets live only in this component tree's state: nothing here writes to storage, the address bar or history,
 * and results never offer "Send to" (the workspace also keeps the whole security category out of share links, remembered options and history). */
import { engineText } from "@/components/tools/report-text";
import { AlertTriangle, Download, Eye, EyeOff, KeyRound, ShieldCheck, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import {
  AppButton,
  AppProgress,
  AppTable,
  AppTableBody,
  AppTableCell,
  AppTableHead,
  AppTableHeaderCell,
  AppTableRow,
} from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import { outputLabelOf } from "../../lib/labels";
import type { LayoutProps } from "../../lib/types";
import { MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import { MAX_TEXT } from "../../hooks/use-tool-runner";
import { InputEditor } from "../../panels/input-editor";
import { PaneButton, PaneFrame } from "../../panels/pane-frame";
import { useTds } from "./i18n";
import { ChoiceToggle, CopyButton, SecretInput, StrengthMeter, numberLocale, passwordBits, strengthOf } from "./shared";

type Report = Record<string, unknown>;
const str = (r: Report, k: string) => (typeof r[k] === "string" ? (r[k] as string) : "");
const numOf = (r: Report, k: string) => (typeof r[k] === "number" ? (r[k] as number) : 0);
const fieldOf = (props: LayoutProps, name: string): OptionField | undefined =>
  (props.detail.definition.options ?? []).find((f) => f.name === name);

/** The category pre-fills a well-known demo password so its sample runs. A real secret is never protected by it, so start empty. */
function useClearDemoPassword(props: LayoutProps) {
  const { setValue, values } = props.session;
  const demo = fieldOf(props, "password")?.default;
  // Until the visitor types or asks for a sample, the pre-filled demo password is removed (the session restores its defaults after loading, so this keeps watching).
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current && demo !== undefined && values.password === demo) setValue("password", "");
  }, [demo, setValue, values.password]);
  return useCallback(() => {
    touched.current = true;
  }, []);
}

function Note({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground" data-testid={testId}>
      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** Shared frame for a security result: empty / error / stale states around the tool's own content. */
function SecretFrame({
  props,
  actions,
  children,
}: {
  props: LayoutProps;
  actions?: React.ReactNode;
  children: (report: Report) => React.ReactNode;
}) {
  const { engine, runner } = props;
  const { t, locale } = useOptionalI18n();
  const label = outputLabelOf(engine, locale, t);
  const report = runner.output?.json ?? null;
  return (
    <PaneFrame label={label} testId="result-pane" actions={report && !runner.error ? actions : undefined}>
      {runner.error ? (
        <div className="p-3">
          <div
            role="alert"
            data-testid="result-error"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {runner.error}
          </div>
        </div>
      ) : !report ? (
        <div
          className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground"
          data-testid="result-empty"
        >
          <KeyRound className="h-6 w-6 opacity-50" aria-hidden="true" />
          <p className="max-w-xs">
            {runner.running ? t("workspace.processing") : t(props.shape.live ? "studio.empty.live" : "studio.empty.manual")}
          </p>
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-col">
          {runner.stale && !runner.running && (
            <p
              role="status"
              data-testid="stale-result-banner"
              className="shrink-0 border-b border-warning/40 bg-warning/10 px-3 py-1 text-xs font-medium text-warning"
            >
              {t("workspace.settingsChanged")}
            </p>
          )}
          <div
            className={cn("min-h-0 flex-1 overflow-auto transition-opacity motion-reduce:transition-none", runner.running && "opacity-60")}
          >
            {children(report)}
          </div>
        </div>
      )}
    </PaneFrame>
  );
}

const downloadText = (text: string, name: string) => {
  try {
    saveBlobAs(new Blob([text], { type: "text/plain;charset=utf-8" }), name);
  } catch {
    /* empty */
  }
};

// =============================================================================================== AES-GCM text

/** Input pane for AES text encryption. */
export function AesInput(props: LayoutProps) {
  const { session, runner, shape, onSample } = props;
  const { t, locale } = useOptionalI18n();
  const tds = useTds();
  const kh = locale === "kh";
  const touch = useClearDemoPassword(props);
  const mode = fieldOf(props, "mode");
  const pw = fieldOf(props, "password");
  const spec = shape.inputs[0];
  const textField = spec?.kind === "field" ? spec.field : undefined;
  const encrypting = String(session.values.mode ?? "encrypt") === "encrypt";
  const password = String(session.values.password ?? "");
  const bits = passwordBits(password);
  const label = (f: OptionField | undefined, fb: string) => (f ? (kh && f.labelKh?.trim() ? f.labelKh : f.label) || fb : fb);
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="aes-input">
      <div className="shrink-0 space-y-3 border-b border-border/60 p-3">
        {mode && (
          <ChoiceToggle
            field={mode}
            value={String(session.values.mode ?? "encrypt")}
            onChange={(v) => session.setValue("mode", v)}
            disabled={runner.running}
          />
        )}
        <SecretInput
          id="aes-password"
          testId="password-input"
          label={label(pw, t("studio.input"))}
          value={password}
          onChange={(v) => {
            touch();
            session.setValue("password", v);
          }}
          placeholder={pw ? (kh && pw.placeholderKh?.trim() ? pw.placeholderKh : pw.placeholder) : undefined}
          disabled={runner.running}
        />
        {encrypting && password && <StrengthMeter strength={strengthOf(bits)} bits={bits} testId="password-meter" />}
        <Note testId="local-only-note">{tds("localOnly")}</Note>
      </div>
      <div className="min-h-[8rem] flex-1">
        {spec && textField && (
          <InputEditor
            id={spec.id.replace(/[^a-z0-9-]/gi, "-")}
            label={label(textField, t("studio.input"))}
            value={session.inputText(spec.id)}
            onChange={(v) => session.setInputText(spec.id, v)}
            language="text"
            placeholder={kh && textField.placeholderKh?.trim() ? textField.placeholderKh : textField.placeholder}
            onSample={
              onSample
                ? () => {
                    touch();
                    onSample();
                  }
                : undefined
            }
            maxChars={MAX_TEXT}
            disabled={runner.running}
          />
        )}
      </div>
    </div>
  );
}

/** Output pane for AES text encryption. */
export function AesOutput(props: LayoutProps) {
  const tds = useTds();
  const { t } = useOptionalI18n();
  return (
    <SecretFrame
      props={props}
      actions={
        <>
          <CopyButton
            text={str(props.runner.output?.json ?? {}, "encryptedText") || str(props.runner.output?.json ?? {}, "decryptedText")}
            testId="result-copy"
          />
          <PaneButton
            icon={<Download />}
            testId="result-download"
            onClick={() => {
              const r = props.runner.output?.json ?? {};
              const enc = str(r, "encryptedText");
              downloadText(enc || str(r, "decryptedText"), enc ? "encrypted.txt" : "decrypted.txt");
            }}
          >
            {t("workspace.download")}
          </PaneButton>
        </>
      }
    >
      {(r) => {
        const enc = str(r, "encryptedText");
        const body = enc || str(r, "decryptedText");
        return (
          <div className="space-y-3 p-3" data-testid="aes-result">
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {engineText(t, str(r, "answer"))}
            </p>
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              <div>
                <dt className="sr-only">{tds("keyType")}</dt>
                <dd>{str(r, "algorithm")}</dd>
              </div>
              <div>
                <dd>{engineText(t, str(r, "keyDerivation"))}</dd>
              </div>
            </dl>
            <div>
              <h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {tds(enc ? "encryptedText" : "decryptedText")}
              </h4>
              <pre
                className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded-lg border border-border/60 bg-editor p-3 font-mono text-sm"
                data-testid="aes-output-text"
              >
                {body}
              </pre>
            </div>
          </div>
        );
      }}
    </SecretFrame>
  );
}

// =============================================================================================== file vault

/** Input pane for the file vault tool. */
export function VaultInput(props: LayoutProps) {
  const { session, runner, shape } = props;
  const { t, locale } = useOptionalI18n();
  const tds = useTds();
  const kh = locale === "kh";
  const touch = useClearDemoPassword(props);
  const rules = shape.files!;
  const mode = fieldOf(props, "mode");
  const pw = fieldOf(props, "password");
  const password = String(session.values.password ?? "");
  const encrypting = String(session.values.mode ?? "encrypt") === "encrypt";
  const bits = passwordBits(password);
  return (
    <div className="space-y-4" data-testid="vault-input">
      {mode && (
        <ChoiceToggle
          field={mode}
          value={String(session.values.mode ?? "encrypt")}
          onChange={(v) => session.setValue("mode", v)}
          disabled={runner.running}
        />
      )}
      <FileDropzone
        label={rules.label || t("workspace.selectLocalFile", { accept: rules.accept.join(", ") })}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running}
        maxFileMb={MAX_LOCAL_FILE_MB}
      />
      <SecretInput
        id="vault-password"
        testId="password-input"
        label={pw ? ((kh && pw.labelKh?.trim() ? pw.labelKh : pw.label) ?? "") : ""}
        value={password}
        onChange={(v) => {
          touch();
          session.setValue("password", v);
        }}
        placeholder={pw ? (kh && pw.placeholderKh?.trim() ? pw.placeholderKh : pw.placeholder) : undefined}
        disabled={runner.running}
      />
      {encrypting && password && <StrengthMeter strength={strengthOf(bits)} bits={bits} testId="password-meter" />}
      <Note testId="local-only-note">{tds("vaultNote")}</Note>
    </div>
  );
}

// =============================================================================================== SSH key pair

/** Input pane for the SSH key generator. */
export function SshInput(props: LayoutProps) {
  const { session, runner } = props;
  const tds = useTds();
  const type = fieldOf(props, "type");
  const bits = fieldOf(props, "bits");
  const comment = fieldOf(props, "comment");
  const rsa = String(session.values.type ?? "ed25519") === "rsa";
  const shown = [rsa ? bits : undefined, comment].filter((f): f is OptionField => Boolean(f));
  // The engine reports a passphrase but does not encrypt the key with it, so the box is not offered and is always empty.
  useEffect(() => {
    if (session.values.passphrase) session.setValue("passphrase", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `session` changes every render; only a typed passphrase should trigger the clear
  }, [session.values.passphrase]);
  return (
    <div className="space-y-4" data-testid="ssh-input">
      {type && (
        <ChoiceToggle
          field={type}
          value={String(session.values.type ?? "ed25519")}
          onChange={(v) => session.setValue("type", v)}
          disabled={runner.running}
        />
      )}
      <OptionsForm fields={shown} values={session.values} onChange={session.setValues} disabled={runner.running} hideFieldExamples />
      <Note testId="local-only-note">{tds("localOnly")}</Note>
    </div>
  );
}

/** Output pane for the SSH key generator. */
export function SshOutput(props: LayoutProps) {
  const tds = useTds();
  const { t } = useOptionalI18n();
  const [reveal, setReveal] = useState(false);
  return (
    <SecretFrame props={props}>
      {(r) => {
        const pub = str(r, "publicKey");
        const priv = str(r, "privateKey");
        const kind = str(r, "type");
        const base = kind === "ssh-rsa" ? "id_rsa" : "id_ed25519";
        const bitsValue = numOf(r, "bits");
        return (
          <div className="space-y-4 p-3" data-testid="ssh-result">
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {engineText(t, str(r, "answer"))}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
              <dt className="text-muted-foreground">{tds("keyType")}</dt>
              <dd className="font-medium" data-testid="ssh-type">
                {kind}
              </dd>
              <dt className="text-muted-foreground">{tds("keySize")}</dt>
              <dd className="font-medium">{bitsValue}</dd>
              <dt className="text-muted-foreground">{tds("fingerprint")}</dt>
              <dd className="break-all font-mono" data-testid="ssh-fingerprint">
                {str(r, "fingerprintSha256")}
              </dd>
            </dl>
            <section aria-label={tds("publicKey")} data-testid="ssh-public">
              <div className="mb-1 flex items-center justify-between gap-2">
                <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{tds("publicKey")}</h4>
                <div className="flex gap-0.5">
                  <CopyButton text={pub} testId="ssh-copy-public" />
                  <PaneButton icon={<Download />} testId="ssh-download-public" onClick={() => downloadText(`${pub}\n`, `${base}.pub`)}>
                    {tds("keyDownloadPub")}
                  </PaneButton>
                </div>
              </div>
              <pre className="whitespace-pre-wrap break-all rounded-lg border border-border/60 bg-editor p-3 font-mono text-xs">{pub}</pre>
            </section>
            <section aria-label={tds("privateKey")} data-testid="ssh-private">
              <div className="mb-1 flex items-center justify-between gap-2">
                <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{tds("privateKey")}</h4>
                <div className="flex gap-0.5">
                  <PaneButton
                    icon={reveal ? <EyeOff /> : <Eye />}
                    pressed={reveal}
                    onClick={() => setReveal((v) => !v)}
                    testId="ssh-reveal"
                  >
                    {reveal ? tds("hideKey") : tds("revealKey")}
                  </PaneButton>
                  <CopyButton text={priv} testId="ssh-copy-private" />
                  <PaneButton icon={<Download />} testId="ssh-download-private" onClick={() => downloadText(priv, base)}>
                    {tds("keyDownloadPriv")}
                  </PaneButton>
                </div>
              </div>
              <pre
                className={cn(
                  "max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-border/60 bg-editor p-3 font-mono text-xs",
                  !reveal && "select-none blur-sm",
                )}
                aria-hidden={!reveal}
                data-testid="ssh-private-text"
              >
                {reveal ? priv : priv.replace(/[^\n]/g, "•").slice(0, 400)}
              </pre>
            </section>
            <p
              className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning"
              data-testid="ssh-warning"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {tds("keepSecret")}
            </p>
          </div>
        );
      }}
    </SecretFrame>
  );
}

// =============================================================================================== TOTP

function randomBase32(len = 32): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % 32]).join("");
}

/** Input pane for the authenticator code tool. */
export function TotpInput(props: LayoutProps) {
  const { session, runner } = props;
  const tds = useTds();
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  const secret = fieldOf(props, "secret");
  const rest = (props.detail.definition.options ?? []).filter((f) => f.name !== "secret");
  return (
    <div className="space-y-4" data-testid="totp-input">
      <div className="space-y-2">
        <SecretInput
          id="totp-secret"
          testId="secret-input"
          label={secret ? (kh && secret.labelKh?.trim() ? secret.labelKh : secret.label) : ""}
          value={String(session.values.secret ?? "")}
          onChange={(v) => session.setValue("secret", v)}
          placeholder={secret?.placeholder}
          disabled={runner.running && !props.shape.live}
        />
        <AppButton
          type="button"
          variant="outline"
          leftIcon={<Sparkles className="h-3.5 w-3.5" />}
          onClick={() => session.setValue("secret", randomBase32())}
          data-testid="totp-new-secret"
        >
          {tds("newSecret")}
        </AppButton>
      </div>
      <OptionsForm fields={rest} values={session.values} onChange={session.setValues} hideFieldExamples />
      <Note testId="local-only-note">{tds("secretFor")}</Note>
    </div>
  );
}

function QrSvg({ text, label }: { text: string; label: string }) {
  const modules = useMemo(() => {
    try {
      const qr = qrcode(0, "M");
      qr.addData(text);
      qr.make();
      const n = qr.getModuleCount();
      let d = "";
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
      return { n, d };
    } catch {
      return null;
    }
  }, [text]);
  if (!modules) return null;
  const size = modules.n + 8;
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      className="h-36 w-36 shrink-0 rounded-lg bg-white"
      shapeRendering="crispEdges"
      data-testid="totp-qr"
    >
      <path d={modules.d} fill="#000" />
    </svg>
  );
}

/** Output pane for the authenticator code tool. */
export function TotpOutput(props: LayoutProps) {
  const { runner, session } = props;
  const tds = useTds();
  const { locale } = useOptionalI18n();
  const output = runner.output;
  const report = output?.json ?? null;
  const fixedTime = String(session.values.at_time ?? "").trim() !== "";
  const [left, setLeft] = useState<number | null>(null);
  const receivedAt = useRef(0);
  const refreshed = useRef<unknown>(null);
  const { run } = runner;

  // Count down on the device clock; when the code expires, ask the tool for the next one.
  useEffect(() => {
    if (!report) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setLeft(null);
      return;
    }
    receivedAt.current = Date.now();
    const total = numOf(report, "secondsRemaining");
    setLeft(total);
    if (fixedTime) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, total - (Date.now() - receivedAt.current) / 1000);
      setLeft(Math.ceil(remaining));
      if (remaining <= 0 && refreshed.current !== output) {
        refreshed.current = output;
        run();
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [report, output, fixedTime, run]);

  const group = (code: string) =>
    code.length % 2 === 0 || code.length === 7
      ? `${code.slice(0, Math.ceil(code.length / 2))} ${code.slice(Math.ceil(code.length / 2))}`
      : code;
  const fmt = (n: number) => n.toLocaleString(numberLocale(locale));

  return (
    <SecretFrame props={props}>
      {(r) => {
        const period = Math.max(1, numOf(r, "periodSeconds"));
        const remaining = fixedTime ? numOf(r, "secondsRemaining") : (left ?? numOf(r, "secondsRemaining"));
        const uri = str(r, "otpauthUri");
        const pct = Math.max(0, Math.min(100, (remaining / period) * 100));
        return (
          <div className="space-y-4 p-3" data-testid="totp-result">
            <div className="rounded-2xl border border-border/70 bg-muted/20 p-4 text-center">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{tds("currentCode")}</p>
              <p
                className="my-1 font-mono text-4xl font-medium tabular-nums tracking-widest sm:text-5xl"
                data-testid="totp-code"
                aria-live="off"
              >
                {group(str(r, "currentCode"))}
              </p>
              {!fixedTime && (
                <>
                  <AppProgress
                    className="mx-auto mt-2 h-1.5 w-full max-w-xs bg-muted"
                    indicatorClassName={remaining <= 5 ? "bg-error" : "bg-primary"}
                    value={pct}
                    aria-label={tds("expiresIn", { seconds: fmt(remaining) })}
                  />
                  <p className="mt-1.5 text-xs tabular-nums text-muted-foreground" data-testid="totp-expires">
                    {tds("expiresIn", { seconds: fmt(remaining) })}
                  </p>
                </>
              )}
              <div className="mt-2 flex justify-center">
                <CopyButton text={str(r, "currentCode")} testId="totp-copy-code" />
              </div>
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {tds("nextCode")}:{" "}
              <span className="font-mono font-medium tabular-nums text-foreground" data-testid="totp-next">
                {group(str(r, "nextCode"))}
              </span>
            </p>
            {uri && (
              <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-border/70 p-3" aria-label={tds("setupLink")}>
                <QrSvg text={uri} label={tds("scanToAdd")} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{tds("scanToAdd")}</h4>
                  <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]" data-testid="totp-uri">
                    {uri.split(/(?=[?&])/).map((segment, i) => (
                      <span key={i}>
                        <wbr />
                        {segment}
                      </span>
                    ))}
                  </p>
                  <CopyButton text={uri} testId="totp-copy-uri" label={tds("setupLink")} />
                </div>
              </section>
            )}
          </div>
        );
      }}
    </SecretFrame>
  );
}

// =============================================================================================== password entropy

const PATTERN_FIELDS = ["length", "lower", "upper", "digits", "symbols", "extra"];

/** Input pane for the password strength tool. */
export function EntropyInput(props: LayoutProps) {
  const { session, runner } = props;
  const tds = useTds();
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  const pw = fieldOf(props, "password");
  const password = String(session.values.password ?? "");
  const pattern = (props.detail.definition.options ?? []).filter((f) => PATTERN_FIELDS.includes(f.name));
  const typed = password.length > 0;
  return (
    <div className="space-y-4" data-testid="entropy-input">
      <div className="space-y-2">
        <SecretInput
          id="entropy-password"
          testId="password-input"
          label={tds("passwordBox")}
          value={password}
          onChange={(v) => session.setValue("password", v)}
          placeholder={pw ? (kh && pw.placeholderKh?.trim() ? pw.placeholderKh : pw.placeholder) : undefined}
        />
        <StrengthMeter strength={strengthOf(passwordBits(password))} bits={passwordBits(password)} testId="password-meter" />
      </div>
      <fieldset
        className={cn("space-y-3 rounded-2xl border border-border/70 p-3", typed && "opacity-50")}
        disabled={typed || runner.running}
        data-testid="entropy-pattern"
      >
        <legend className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{tds("patternBox")}</legend>
        {typed && (
          <p className="text-xs text-muted-foreground" data-testid="entropy-pattern-off">
            {tds("patternOff")}
          </p>
        )}
        <OptionsForm fields={pattern} values={session.values} onChange={session.setValues} hideFieldExamples />
      </fieldset>
      <Note testId="local-only-note">{tds("localOnly")}</Note>
    </div>
  );
}

interface CrackRow {
  attack: string;
  "guesses per second": string;
  "average time to guess": string;
}

/** Output pane for the password strength tool. */
export function EntropyOutput(props: LayoutProps) {
  const tds = useTds();
  const { locale, t } = useOptionalI18n();
  const typed = String(props.session.values.password ?? "").length > 0;
  return (
    <SecretFrame props={props}>
      {(r) => {
        const bits = numOf(r, "entropyBits");
        const rows = (Array.isArray(r.crackTimes) ? r.crackTimes : []) as CrackRow[];
        const lvl = strengthOf(bits);
        const fmt = (n: number) => n.toLocaleString(numberLocale(locale));
        return (
          <div className="space-y-4 p-3" data-testid="entropy-result">
            <div className="rounded-2xl border border-border/70 bg-muted/20 p-4">
              <p className="flex items-baseline gap-2">
                <span className="text-4xl font-medium tabular-nums" data-testid="entropy-bits">
                  {bits.toLocaleString(numberLocale(locale), { maximumFractionDigits: 1 })}
                </span>
                <span className="text-sm text-muted-foreground">{tds("bitsOfEntropy")}</span>
              </p>
              <div className="mt-3">
                <StrengthMeter strength={lvl} testId="entropy-meter" large />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{tds(typed ? "fromPassword" : "fromPattern")}</p>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                [tds("length"), fmt(numOf(r, "length"))],
                [tds("characterPool"), fmt(numOf(r, "characterPool"))],
                [tds("combinations"), engineText(t, str(r, "possibleCombinations"))],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-border/60 px-2 py-2">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="break-all text-sm font-medium tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <section>
              <h4 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{tds("crackHeading")}</h4>
              <div className="overflow-x-auto rounded-lg border border-border/60">
                <AppTable className="w-full min-w-[28rem] text-left text-xs" data-testid="crack-table">
                  <AppTableHead className="bg-muted/50 text-muted-foreground">
                    <AppTableRow>
                      <AppTableHeaderCell scope="col" className="px-3 py-2 font-medium">
                        {tds("crackAttack")}
                      </AppTableHeaderCell>
                      <AppTableHeaderCell scope="col" className="px-3 py-2 text-right font-medium">
                        {tds("crackSpeed")}
                      </AppTableHeaderCell>
                      <AppTableHeaderCell scope="col" className="px-3 py-2 text-right font-medium">
                        {tds("crackTime")}
                      </AppTableHeaderCell>
                    </AppTableRow>
                  </AppTableHead>
                  <AppTableBody>
                    {rows.map((row) => (
                      <AppTableRow key={row.attack} className="border-t border-border/40 odd:bg-muted/20">
                        <AppTableCell className="px-3 py-2">{engineText(t, row.attack)}</AppTableCell>
                        <AppTableCell className="px-3 py-2 text-right tabular-nums">{row["guesses per second"]}</AppTableCell>
                        <AppTableCell className="px-3 py-2 text-right font-medium tabular-nums">
                          {engineText(t, row["average time to guess"])}
                        </AppTableCell>
                      </AppTableRow>
                    ))}
                  </AppTableBody>
                </AppTable>
              </div>
            </section>
          </div>
        );
      }}
    </SecretFrame>
  );
}
