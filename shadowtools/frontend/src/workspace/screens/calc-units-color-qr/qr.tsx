"use client";

/* QR and barcode tools: a live preview with the size and colours you chose, a download of the previewed file, and readable scan results. */
import { AlertTriangle, Check, Copy, Download, ImageIcon, Loader2, QrCode } from "lucide-react";
import { useMemo, useState } from "react";
import { AppAlert, AppAlertTitle, AppButton, AppImage } from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import { loadCategoryTool } from "@/tools/client";
import type { ClientToolOutput } from "@/tools/types";
import { MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import type { LayoutProps } from "../../lib/types";
import { PaneFrame } from "../../panels/pane-frame";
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

/** The password is only relevant for secured networks. */
export function WifiQrInput({ detail, shape, session, runner }: LayoutProps) {
  const security = session.values.security ?? shape.formFields.find((field) => field.name === "security")?.default;
  const fields = shape.formFields.flatMap((field) =>
    field.name !== "password" ? [field] : security === "nopass" ? [] : [{ ...field, type: "password" as const }],
  );
  return (
    <OptionsForm
      fields={fields}
      values={session.values}
      onChange={session.setValues}
      disabled={runner.running && !shape.live}
      hideFieldExamples
    />
  );
}

/** Use the same upload control for an example and the user's own images. */
export function ScanInput({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const rules = shape.files;
  if (!rules) return null;
  const { tool } = detail;

  const trySample = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const qr = tool.slug === "qr-code-scanner";
      const generator = await loadCategoryTool("qr-barcode-tools", qr ? "styled-qr-code-generator" : "barcode-generator");
      const output = await generator.run({
        text: "",
        options: qr ? { text: "https://example.com", shape: "square" } : { type: "ean13", value: "400638133393", format: "png" },
      });
      const blob = toBlob(output);
      if (!blob || !output.file) throw new Error("Missing sample image");
      session.setFiles([new File([blob], output.file.name, { type: blob.type })]);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <FileDropzone
        label={rules.label}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={(files) => {
          setFailed(false);
          session.setFiles(files);
        }}
        disabled={runner.running || loading}
        maxFileMb={MAX_LOCAL_FILE_MB}
        testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
      />
      {session.files.length === 0 && (
        <AppButton
          type="button"
          variant="outline"
          disabled={loading || runner.running}
          onClick={() => void trySample()}
        >
          {loading ? t("workspace.processing") : t("studio.trySample")}
        </AppButton>
      )}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {locale === "kh" ? "មិនអាចផ្ទុករូបភាពគំរូបានទេ។ សូមសាកម្តងទៀត ឬផ្ទុករូបភាពរបស់អ្នក។" : "Could not load the sample image. Try again or upload your own."}
        </p>
      )}
      {shape.inlineFields.length > 0 && (
        <OptionsForm
          fields={shape.inlineFields}
          values={session.values}
          onChange={session.setValues}
          disabled={runner.running}
          hideFieldExamples
        />
      )}
    </>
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

/** Result pane of the generators: the picture, its details, and a download. */
export function QrPreviewOutput(props: LayoutProps) {
  const { detail, runner } = props;
  const { m } = useMsg();
  const { t, locale } = useOptionalI18n();
  const out = runner.output;
  const blob = useMemo(() => (out ? toBlob(out) : null), [out]);
  const url = useObjectUrl(blob);
  const [failed, setFailed] = useState<string | null>(null);
  const [copiedBlob, setCopiedBlob] = useState<Blob | null>(null);
  const copied = blob !== null && copiedBlob === blob;
  const mime = out?.file?.mime ?? "";
  const isPng = mime === "image/png";
  const isSvg = mime === "image/svg+xml";
  const exporting = runner.running || runner.stale;

  const download = () => {
    if (!blob || !out?.file) return;
    setFailed(null);
    try {
      saveBlobAs(blob, out.file.name);
    } catch {
      setFailed(m("u.downloadFailed"));
    }
  };

  const copyImage = async () => {
    if (!blob || !isPng || typeof ClipboardItem === "undefined") return;
    setFailed(null);
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopiedBlob(blob);
    } catch {
      setFailed(locale === "kh" ? "មិនអាចចម្លងរូបភាពបានទេ។ សូមទាញយក PNG។" : "Could not copy the image. Download the PNG to save it.");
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
        <div className="flex items-center justify-center rounded-2xl border border-border/70 bg-muted p-4">
          {url ? (
            <AppImage
              local
              src={url}
              alt={m("u.qrAlt", { name: detail.tool.name })}
              data-testid="qr-image"
              className="max-h-[22rem] w-auto max-w-full rounded-lg bg-white [image-rendering:pixelated]"
            />
          ) : (
            <ImageIcon className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="qr-downloads">
          {blob && (
            <AppButton
              type="button"
              size="sm"
              leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
              onClick={download}
              disabled={exporting}
              data-testid={isSvg ? "download-svg" : "download-png"}
            >
              {isSvg ? m("u.downloadSvg") : m("u.downloadPng")}
            </AppButton>
          )}
          {isPng && typeof ClipboardItem !== "undefined" && (
            <AppButton
              type="button"
              size="sm"
              variant="ghost"
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={() => void copyImage()}
              disabled={exporting}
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
          <p className="flex items-center gap-1.5 text-xs font-medium text-success" data-testid="scans-back">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {m("u.scansBack")}
          </p>
        )}
        {info?.scans === false && (
          <p className="text-xs font-medium text-warning" role="status">
            {m("u.scansBackNo")}
          </p>
        )}
        {info?.note && info.scans !== false && <Note>{info.note}</Note>}
        {info && <StatGrid items={info.stats} cols={3} />}
      </div>
    );
  }

  return (
    <PaneFrame label={label} testId="result-pane">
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

function parseScan(text: string | undefined): { total: number; files: ScanFile[] } | null {
  if (!text) return null;
  try {
    const v = JSON.parse(text) as Rec;
    return {
      total: Number(v.totalCodes ?? 0),
      files: Array.isArray(v.files) ? (v.files as ScanFile[]) : [],
    };
  } catch {
    return null;
  }
}

/** Result pane of the scanners: one card per code found, with its type, decoded text and a copy button. */
export function ScanResultsOutput(props: LayoutProps) {
  const { runner } = props;
  const { m } = useMsg();
  const { t, locale } = useOptionalI18n();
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
            scan.total > 0 ? "border-success/40 bg-success/10" : "border-warning/40 bg-warning/10",
          )}
          data-testid="scan-summary"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{m("h.scanFound")}</p>
          <p className="text-3xl font-semibold tabular-nums">{scan.total}</p>
        </section>
        {scan.total === 0 && (
          <Note>
            {locale === "kh"
              ? "សាកល្បងរូបភាពច្បាស់ជាងមុន ដែលបង្ហាញកូដទាំងមូល និងមានចន្លោះទំនេរជុំវិញ។"
              : "Try a sharper picture that shows the whole code with clear space around it."}
          </Note>
        )}
        {scan.files.map((f, fi) => (
          <section key={fi} className="space-y-2">
            <h4 className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-muted-foreground">
              <span className="break-all">{String(f.file ?? "")}</span>
              {f.width && f.height ? (
                <span className="font-normal tabular-nums">
                  {f.width} × {f.height} px
                </span>
              ) : null}
            </h4>
            {(f.codes ?? []).map((code, ci) => (
              <article key={ci} className="space-y-1.5 rounded-2xl border border-border/70 bg-card p-3" data-testid="scan-code">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    {String(code.type ?? "")}
                  </span>
                  {code.contentType && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      {m.val(String(code.contentType))}
                    </span>
                  )}
                  {code.characters !== undefined && (
                    <span className="text-xs tabular-nums text-muted-foreground">{m("u.characters", { count: code.characters })}</span>
                  )}
                </div>
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 break-all font-mono text-sm" data-testid="scan-text">
                    {String(code.text ?? "")}
                  </p>
                  <CopyButton text={String(code.text ?? "")} id={`scan-${fi}-${ci}`} />
                </div>
                {code.wifi && (
                  <p className="break-words text-xs text-muted-foreground">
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
