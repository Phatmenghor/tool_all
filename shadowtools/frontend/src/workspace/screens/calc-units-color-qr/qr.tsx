"use client";

/* QR and barcode tools: a live preview with the size and colours you chose, PNG and SVG download, and readable scan results. */
import { AlertTriangle, Check, Copy, Download, ImageIcon, Loader2, QrCode } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { AppAlert, AppAlertTitle, AppButton } from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { withDefaults } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { ClientToolOutput } from "@/tools/types";
import type { LayoutProps } from "../../lib/types";
import { PaneButton, PaneFrame } from "../../panels/pane-frame";
import { useObjectUrl } from "../../viewers/file-preview";
import { CopyButton, Note, StatGrid, type Rec, type StatItem } from "./kit";
import { useMsg } from "./messages";

const toBlob = (o: ClientToolOutput): Blob | null => {
  if (!o.file) return null;
  return o.file.content instanceof Blob ? o.file.content : new Blob([o.file.content], { type: o.file.mime });
};

/** Optional logo for the styled QR code, shown under the form. */
export function LogoPicker(props: LayoutProps) {
  const { session, shape, runner } = props;
  const { m } = useMsg();
  if (!shape.files) return null;
  return (
    <div className="space-y-1.5" data-testid="logo-picker">
      <FileDropzone
        label={m("u.logoLabel")}
        accept={shape.files.accept}
        max={1}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running && !shape.live}
        maxFileMb={10}
      />
    </div>
  );
}

const INFO_KEYS = ["version", "errorCorrection", "shape", "type", "code", "modules", "checkDigit", "hasLogo"];

function infoItems(
  out: ClientToolOutput,
  m: ReturnType<typeof useMsg>["m"],
): { stats: StatItem[]; note: string | null; scans: boolean | null } {
  const meta = (out.json ?? out.meta ?? {}) as Rec;
  const stats: StatItem[] = [];
  if (meta.widthPx && meta.heightPx) stats.push({ label: m.label("size"), value: `${String(meta.widthPx)} × ${String(meta.heightPx)} px` });
  for (const k of INFO_KEYS) {
    const v = meta[k];
    if (v === undefined || v === null || v === "") continue;
    stats.push({
      label: m.label(k),
      value: typeof v === "boolean" ? (v ? m("v.yes") : m("v.no")) : String(v),
      copy: k === "code" ? String(v) : undefined,
    });
  }
  if (out.file?.content instanceof Blob || typeof out.file?.content === "string") {
    const size = out.file.content instanceof Blob ? out.file.content.size : new Blob([out.file.content]).size;
    stats.push({ label: m.label("fileSize"), value: size < 1024 ? `${size} B` : `${(size / 1024).toFixed(1)} KB` });
  }
  return {
    stats,
    note: typeof meta.note === "string" ? meta.note : null,
    scans: typeof meta.scansBack === "boolean" ? meta.scansBack : null,
  };
}

/** Result pane of the generators: the picture, what it is, and PNG / SVG downloads. */
export function QrPreviewOutput(props: LayoutProps) {
  const { detail, engine, runner, session } = props;
  const { m } = useMsg();
  const { t } = useOptionalI18n();
  const out = runner.output;
  const blob = useMemo(() => (out ? toBlob(out) : null), [out]);
  const url = useObjectUrl(blob);
  const [busy, setBusy] = useState<"png" | "svg" | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const mime = out?.file?.mime ?? "";
  const isPng = mime === "image/png";
  const isSvg = mime === "image/svg+xml";
  const canSvg = detail.tool.slug !== "styled-qr-code-generator";
  const stem = (out?.file?.name ?? detail.tool.slug).replace(/\.[a-z0-9]+$/i, "");

  const download = useCallback(
    async (kind: "png" | "svg") => {
      if (!out) return;
      setFailed(null);
      try {
        if ((kind === "png" && isPng) || (kind === "svg" && isSvg)) {
          const b = toBlob(out);
          if (b) saveBlobAs(b, `${stem}.${kind}`);
          return;
        }
        setBusy(kind);
        const res = await engine.run({
          text: "",
          options: { ...withDefaults(detail.definition.options ?? [], session.values), format: kind },
          files: session.files,
        });
        const b = res ? toBlob(res) : null;
        if (!b) throw new Error("empty");
        saveBlobAs(b, `${stem}.${kind}`);
      } catch (e) {
        setFailed(e instanceof Error ? e.message : m("u.downloadFailed"));
      } finally {
        setBusy(null);
      }
    },
    [out, isPng, isSvg, stem, engine, detail.definition.options, session.values, session.files, m],
  );

  const copyImage = async () => {
    if (!blob || !isPng || typeof ClipboardItem === "undefined") return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked */
    }
  };

  const info = out ? infoItems(out, m) : null;
  const label = t("studio.output");

  let body: React.ReactNode;
  if (runner.error && !out) {
    body = (
      <div className="p-3">
        <AppAlert variant="destructive" role="alert" data-testid="result-error">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle>{runner.error}</AppAlertTitle>
        </AppAlert>
        <p className="mt-2 text-xs text-muted-foreground">{m("u.qrFixHint")}</p>
      </div>
    );
  } else if (!out) {
    body = (
      <div
        className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground"
        data-testid="result-empty"
      >
        {runner.running ? (
          <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <QrCode className="h-8 w-8 opacity-50" aria-hidden="true" />
        )}
        <p className="max-w-xs text-sm">{runner.running ? t("workspace.processing") : m("u.qrEmpty")}</p>
      </div>
    );
  } else {
    body = (
      <div className={cn("h-full space-y-3 overflow-auto p-3 sm:p-4", runner.running && "opacity-70")} data-testid="qr-result">
        <div className="flex items-center justify-center rounded-2xl border border-border/70 bg-[repeating-conic-gradient(#e4e4e7_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-4 dark:bg-[repeating-conic-gradient(#3f3f46_0%_25%,#27272a_0%_50%)]">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt={m("u.qrAlt", { name: detail.tool.name })}
              data-testid="qr-image"
              className="max-h-[22rem] w-auto max-w-full rounded-lg bg-white shadow-sm [image-rendering:pixelated]"
            />
          ) : (
            <ImageIcon className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="qr-downloads">
          <AppButton
            type="button"
            size="sm"
            leftIcon={busy === "png" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            onClick={() => void download("png")}
            disabled={busy !== null}
            data-testid="download-png"
          >
            {m("u.downloadPng")}
          </AppButton>
          {canSvg && (
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              leftIcon={busy === "svg" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              onClick={() => void download("svg")}
              disabled={busy !== null}
              data-testid="download-svg"
            >
              {m("u.downloadSvg")}
            </AppButton>
          )}
          {isPng && typeof ClipboardItem !== "undefined" && (
            <AppButton
              type="button"
              size="sm"
              variant="ghost"
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={() => void copyImage()}
              data-testid="copy-image"
            >
              {copied ? m("u.copied") : m("u.copyImage")}
            </AppButton>
          )}
        </div>
        {failed && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {failed}
          </p>
        )}
        {info?.scans === true && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400" data-testid="scans-back">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {m("u.scansBack")}
          </p>
        )}
        {info?.scans === false && (
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400" role="status">
            {m("u.scansBackNo")}
          </p>
        )}
        {info && info.note && <Note>{info.note}</Note>}
        {info && <StatGrid items={info.stats} cols={3} />}
      </div>
    );
  }

  return (
    <PaneFrame
      label={label}
      testId="result-pane"
      actions={
        out ? (
          <PaneButton icon={<Download />} onClick={() => void download(isSvg ? "svg" : "png")} testId="result-download">
            {t("workspace.download")}
          </PaneButton>
        ) : null
      }
    >
      {body}
    </PaneFrame>
  );
}

/* ---------------- scanners ---------------- */

interface ScanCode extends Rec {
  type?: string;
  text?: string;
  contentType?: string;
  url?: string;
  wifi?: Rec;
  name?: string;
  address?: string;
  number?: string;
  coordinates?: string;
  summary?: string;
  characters?: number;
}

interface ScanFile extends Rec {
  file?: string;
  width?: number;
  height?: number;
  count?: number;
  codes?: ScanCode[];
}

function parseScan(text: string | undefined): { total: number; files: ScanFile[]; note: string | null } | null {
  if (!text) return null;
  try {
    const v = JSON.parse(text) as Rec;
    return {
      total: Number(v.totalCodes ?? 0),
      files: Array.isArray(v.files) ? (v.files as ScanFile[]) : [],
      note: typeof v.note === "string" ? v.note : null,
    };
  } catch {
    return null;
  }
}

/** Result pane of the scanners: one card per code found, with its type, decoded text and a copy button. */
export function ScanResultsOutput(props: LayoutProps) {
  const { runner } = props;
  const { m } = useMsg();
  const { t } = useOptionalI18n();
  const out = runner.output;
  const scan = parseScan(out?.text);
  let body: React.ReactNode;
  if (runner.error && !out) {
    body = (
      <div className="p-3">
        <AppAlert variant="destructive" role="alert" data-testid="result-error">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle>{runner.error}</AppAlertTitle>
        </AppAlert>
      </div>
    );
  } else if (!out || !scan) {
    body = (
      <div
        className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground"
        data-testid="result-empty"
      >
        {runner.running ? (
          <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <QrCode className="h-8 w-8 opacity-50" aria-hidden="true" />
        )}
        <p className="max-w-xs text-sm">{runner.running ? t("workspace.processing") : m("u.scanEmpty")}</p>
      </div>
    );
  } else {
    body = (
      <div className="h-full space-y-3 overflow-auto p-3 sm:p-4" data-testid="scan-results">
        <section
          className={cn(
            "rounded-2xl border p-4",
            scan.total > 0 ? "border-emerald-500/40 bg-emerald-500/5" : "border-amber-500/40 bg-amber-500/5",
          )}
          data-testid="scan-summary"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{m("h.scanFound")}</p>
          <p className="text-3xl font-bold tabular-nums">{scan.total}</p>
        </section>
        {scan.note && <Note>{scan.note}</Note>}
        {scan.files.map((f, fi) => (
          <section key={fi} className="space-y-2">
            <h4 className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-muted-foreground">
              <span className="break-all">{String(f.file ?? "")}</span>
              {f.width && f.height ? (
                <span className="font-normal tabular-nums">
                  {f.width} × {f.height} px
                </span>
              ) : null}
            </h4>
            {(f.codes ?? []).map((code, ci) => (
              <article key={ci} className="space-y-1.5 rounded-xl border border-border/70 bg-card p-3" data-testid="scan-code">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    {String(code.type ?? "")}
                  </span>
                  {code.contentType && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {m.val(String(code.contentType))}
                    </span>
                  )}
                  {code.characters !== undefined && (
                    <span className="text-[11px] tabular-nums text-muted-foreground">{m("u.characters", { count: code.characters })}</span>
                  )}
                </div>
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 break-all font-mono text-sm" data-testid="scan-text">
                    {String(code.text ?? "")}
                  </p>
                  <CopyButton text={String(code.text ?? "")} id={`scan-${fi}-${ci}`} />
                </div>
                {code.wifi && (
                  <p className="text-xs text-muted-foreground">
                    {m("k.network")}: <span className="font-medium text-foreground">{String(code.wifi.network ?? "")}</span> ·{" "}
                    {m("k.security")}: <span className="font-medium text-foreground">{String(code.wifi.security ?? "")}</span> ·{" "}
                    {m("k.hasPassword")}: {code.wifi.hasPassword ? m("v.yes") : m("v.no")}
                  </p>
                )}
              </article>
            ))}
            {(f.codes ?? []).length === 0 && <p className="text-sm text-muted-foreground">{m("u.noCodeInFile")}</p>}
          </section>
        ))}
      </div>
    );
  }
  return (
    <PaneFrame
      label={t("studio.output")}
      testId="result-pane"
      actions={out?.text ? <CopyButton text={out.text} id="json" label={m("u.copyJson")} /> : null}
    >
      {body}
    </PaneFrame>
  );
}
