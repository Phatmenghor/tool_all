"use client";

/* The result pane of the Office and archive tools: the usual result list plus what these tools need on top of it.
 * A size line (before -> after), a ZIP tree (also for the zip you dropped, before you run), a gallery for slide images, a page preview for HTML. */
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArchiveGallery } from "@/components/tools/archive-gallery";
import { formatBytes } from "@/components/tools/file-dropzone";
import { FilePreviewModal, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { ClientToolOutput } from "@/tools/types";
import { outputLabelOf } from "../lib/labels";
import type { LayoutProps } from "../lib/types";
import { ArchiveTree } from "../viewers/archive-tree";
import { saveBlobAs } from "@/lib/download";
import { BatchResults } from "./batch-results";
import { PaneFrame } from "./pane-frame";
import { ResultPane } from "./result-pane";
import { AppButton, AppToggleButton } from "@/components/custom";

export type FileToolsMode =
  /** The zip you drop is the thing to look at (ZIP Inspector, Extract ZIP): the tree shows it before you run. */
  | "tree-input"
  /** The tool makes a zip: look inside it (Create ZIP, Split sheets, PowerPoint to images). */
  | "tree-output"
  /** A web page comes out (Word to HTML): show it rendered. */
  | "html-preview"
  | "default";

type Tab = "contents" | "gallery" | "preview" | "result";

const blobOf = (f: NonNullable<ClientToolOutput["file"]>): Blob =>
  f.content instanceof Blob ? f.content : new Blob([f.content], { type: f.mime });

/** The first ZIP in an output (the file, or an item), with its name. */
export function zipOf(out: ClientToolOutput | null): { blob: Blob; name: string } | null {
  if (!out) return null;
  if (out.file && /\.zip$/i.test(out.file.name)) return { blob: blobOf(out.file), name: out.file.name };
  const it = out.items?.find((i) => i.status === "ok" && i.blob && /\.zip$/i.test(i.outputName ?? ""));
  return it?.blob ? { blob: it.blob, name: it.outputName ?? "archive.zip" } : null;
}

/** Bytes of what the tool produced, or null when it made no file or text. */
export function outputBytes(out: ClientToolOutput | null): number | null {
  if (!out) return null;
  if (out.items && out.items.length > 0) {
    const ok = out.items.filter((i) => i.status === "ok");
    const sizes = ok.map((i) => i.sizeBytes ?? i.blob?.size ?? 0);
    return sizes.length ? sizes.reduce((a, b) => a + b, 0) : null;
  }
  if (out.file) return blobOf(out.file).size;
  if (out.text !== undefined) return new TextEncoder().encode(out.text).length;
  return null;
}

/** Tools whose result is a report about the file, not a smaller or bigger copy of it: before / after sizes would mislead. */
const NO_SIZE_COMPARE = new Set(["file-hash-generator", "file-checksum-verifier", "zip-inspector"]);

/** Output pane for file tools with a tab per result view. */
export function FileToolsOutput({ mode, ...props }: LayoutProps & { mode: FileToolsMode }) {
  const { t, locale } = useOptionalI18n();
  const { runner, session, engine, detail } = props;
  const out = runner.output;
  const [tab, setTab] = useState<Tab | null>(null);
  const [preview, setPreview] = useState<FilePreviewTarget | null>(null);

  const inputZip = mode === "tree-input" ? (session.files.find((f) => /\.zip$/i.test(f.name)) ?? null) : null;
  const outZip = useMemo(() => zipOf(out), [out]);
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== "html-preview" || !out) {
      setHtml(null);
      return;
    }
    const direct = out.html ?? (out.text && /<\w+/.test(out.text) ? out.text : null);
    if (direct) {
      setHtml(direct);
      return;
    }
    const file =
      out.file && /\.html?$/i.test(out.file.name)
        ? blobOf(out.file)
        : out.items?.find((i) => i.status === "ok" && i.blob && /\.html?$/i.test(i.outputName ?? ""))?.blob;
    let cancelled = false;
    if (file) void file.text().then((x) => !cancelled && setHtml(x));
    else setHtml(null);
    return () => {
      cancelled = true;
    };
  }, [mode, out]);
  const isSlides = detail.tool.slug === "powerpoint-to-images";
  const hasBatch = Boolean(out && ((out.items && out.items.length > 0) || out.file));

  const tabs: { id: Tab; label: string }[] = [];
  if (inputZip) tabs.push({ id: "contents", label: t("filews.contents") });
  if (!inputZip && outZip && mode === "tree-output") tabs.push({ id: "contents", label: t("filews.contents") });
  if (!inputZip && outZip && isSlides) tabs.push({ id: "gallery", label: t("filews.gallery") });
  if (html) tabs.push({ id: "preview", label: t("filews.preview") });
  if (tabs.length > 0) tabs.push({ id: "result", label: t("studio.output") });

  // The first tab is shown, and a fresh run moves to the Result tab of tools whose point is the file it makes (Extract ZIP).
  const ran = useRef<ClientToolOutput | null>(null);
  useEffect(() => {
    if (out && out !== ran.current) {
      ran.current = out;
      if (mode === "tree-input" && detail.tool.slug === "extract-zip-archive") setTab("result");
      else setTab(null);
    }
    if (!out) ran.current = null;
  }, [out, mode, detail.tool.slug]);
  const active: Tab = tab && tabs.some((x) => x.id === tab) ? tab : (tabs[0]?.id ?? "result");

  const downloadAll = () => {
    if (!out?.file) return;
    try {
      saveBlobAs(blobOf(out.file), out.file.name);
    } catch {
      /* empty file */
    }
  };

  const inBytes = session.files.reduce((n, f) => n + f.size, 0);
  const outB = outputBytes(out);
  const delta = inBytes > 0 && outB !== null && outB > 0 ? Math.round(((outB - inBytes) / inBytes) * 100) : null;
  const sizeStrip =
    out && session.files.length > 0 && outB !== null && outB > 0 && !NO_SIZE_COMPARE.has(detail.tool.slug) ? (
      <p
        className="flex shrink-0 flex-wrap items-center gap-x-2 border-b border-border/60 bg-muted/20 px-3 py-1.5 text-xs tabular-nums text-muted-foreground"
        data-testid="size-strip"
      >
        <span>
          {t("filews.before")}: <b className="font-semibold text-foreground">{formatBytes(inBytes)}</b>
        </span>
        <ArrowRight className="h-3 w-3" aria-hidden="true" />
        <span>
          {t("filews.after")}: <b className="font-semibold text-foreground">{formatBytes(outB)}</b>
        </span>
        {delta !== null && (
          <span className={cn(delta <= 0 ? "text-emerald-700 dark:text-emerald-400" : "")}>
            ({delta > 0 ? "+" : ""}
            {delta}%)
          </span>
        )}
      </p>
    ) : null;

  const resultBody =
    hasBatch && out ? (
      <PaneFrame label={outputLabelOf(engine, locale, t)} hideHeader testId="result-pane">
        <BatchResults output={out} fallbackName={detail.tool.slug} onDownloadAll={out.file ? downloadAll : undefined} />
      </PaneFrame>
    ) : (
      <ResultPane {...props} hideHeader={tabs.length > 0} />
    );

  if (tabs.length === 0) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-background" data-testid="file-tools-output">
        {sizeStrip}
        <div className="min-h-0 flex-1">
          {hasBatch && out ? (
            <PaneFrame label={outputLabelOf(engine, locale, t)} testId="result-pane">
              <BatchResults output={out} fallbackName={detail.tool.slug} onDownloadAll={out.file ? downloadAll : undefined} />
            </PaneFrame>
          ) : (
            <ResultPane {...props} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background" data-testid="file-tools-output" data-result-pane>
      <div role="tablist" className="flex min-h-9 shrink-0 items-center gap-1 border-b border-border/60 bg-muted/20 px-2 py-1">
        {tabs.map((x) => (
          <AppToggleButton
            key={x.id}
            type="button"
            role="tab"
            active={active === x.id}
            onClick={() => setTab(x.id)}
            data-testid={`output-tab-${x.id}`}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none",
              active === x.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {x.label}
          </AppToggleButton>
        ))}
      </div>
      {active === "result" && sizeStrip}
      <div className="min-h-0 flex-1">
        {active === "contents" && inputZip && <ArchiveTree blob={inputZip} name={inputZip.name} />}
        {active === "contents" && !inputZip && outZip && <ArchiveTree blob={outZip.blob} name={outZip.name} />}
        {active === "gallery" && outZip && (
          <div className="h-full overflow-y-auto p-3">
            <ArchiveGallery blob={outZip.blob} onPreview={setPreview} />
          </div>
        )}
        {active === "preview" && html && (
          <iframe
            title={t("filews.preview")}
            sandbox=""
            srcDoc={html}
            className="h-full w-full border-0 bg-white"
            data-testid="html-preview"
          />
        )}
        {active === "result" && resultBody}
      </div>
      <FilePreviewModal target={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
