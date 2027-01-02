"use client";

/* One text input: the code editor, an empty-state card with a sample and file upload, and the usual header actions. */
import { Braces, Check, Copy, Download, Eraser, FileUp, Minimize2, Sparkles } from "lucide-react";
import { AppButton, AppFileInput } from "@/components/custom";
import { useRef, useState } from "react";
import { copyText } from "@/components/shared/common/copy-text";
import { saveBlobAs } from "@/lib/download";
import { toast } from "sonner";
import { useOptionalI18n } from "@/context/i18n-provider";
import { formatJsonText } from "../lib/auto-format";
import { jsonErrorLine, tryParseJson } from "../lib/json-views";
import type { CodeLanguage } from "../lib/types";
import { CodeField } from "../viewers/code-field";
import { PaneButton, PaneFrame } from "./pane-frame";

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  language: CodeLanguage;
  placeholder?: string;
  /** A ready-made sample for the empty state. */
  sample?: string;
  onSample?: () => void;
  maxChars: number;
  disabled?: boolean;
  /** Hide the header (a single input with its label shown elsewhere). */
  hideHeader?: boolean;
  /** Hide the text-file upload (the family offers its own way to open binary files). */
  hideUpload?: boolean;
  /** Indent pasted and sample JSON. */
  autoFormat?: boolean;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Text input pane with sample, upload and drop support. */
export function InputEditor({
  id,
  label,
  value,
  onChange,
  language,
  placeholder,
  sample,
  onSample,
  maxChars,
  disabled,
  hideHeader,
  hideUpload,
  autoFormat = true,
}: Props) {
  const { t } = useOptionalI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const isJson = language === "json";
  const err = isJson ? jsonErrorLine(value) : null;
  const empty = value.length === 0;
  const tooLong = value.length > maxChars;
  const parsed = isJson ? tryParseJson(value) : null;
  const pasted = useRef(false);
  const [copied, setCopied] = useState(false);
  const tidy = (text: string) => (isJson && autoFormat && text.length <= maxChars ? formatJsonText(text) : text);

  const reformat = (indent: number | undefined) => {
    if (!parsed?.ok) return;
    onChange(JSON.stringify(parsed.value, null, indent));
  };

  const loadSample = () => {
    const previous = value;
    if (onSample) onSample();
    else onChange(tidy(sample ?? ""));
    // the sample replaces what was typed, so it can be taken back
    if (previous) toast(t("studio.sampleLoaded"), { action: { label: t("studio.undo"), onClick: () => onChange(previous) } });
  };

  const copy = async () => {
    if (!(await copyText(value))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const download = () => {
    try {
      saveBlobAs(new Blob([value], { type: "text/plain;charset=utf-8" }), `${id}.${isJson ? "json" : "txt"}`);
    } catch (failed) {
      toast.error(failed instanceof Error ? failed.message : t("studio.copyFailed"));
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_UPLOAD_BYTES) {
      toast.error(t("studio.fileTooBig", { mb: 5 }));
      return;
    }
    try {
      const text = await f.text();
      if (text.length > maxChars) toast.error(t("studio.textTooLong"));
      else onChange(text);
    } catch {
      toast.error(t("studio.fileUnreadable"));
    }
  };

  return (
    <PaneFrame
      label={label}
      hideHeader={hideHeader}
      testId={`input-pane-${id}`}
      actions={
        <>
          {!disabled && (sample !== undefined || onSample) && (
            <PaneButton
              icon={<Sparkles />}
              onClick={loadSample}
              testId="input-try-sample"
              className="[@container(min-width:35rem)]:[&>span]:not-sr-only"
            >
              {t("studio.sample")}
            </PaneButton>
          )}
          <PaneButton icon={copied ? <Check /> : <Copy />} onClick={() => void copy()} disabled={empty} testId="input-copy">
            {copied ? t("workspace.copied") : t("workspace.copy")}
          </PaneButton>
        </>
      }
      secondaryActions={
        <>
          {!hideUpload && (
            <PaneButton icon={<FileUp />} onClick={() => fileRef.current?.click()} disabled={disabled} testId="input-upload-header">
              {t("studio.upload")}
            </PaneButton>
          )}
          {isJson && (
            <>
              <PaneButton icon={<Braces />} onClick={() => reformat(2)} disabled={!parsed?.ok || disabled} testId="input-format">
                {t("studio.format")}
              </PaneButton>
              <PaneButton icon={<Minimize2 />} onClick={() => reformat(undefined)} disabled={!parsed?.ok || disabled} testId="input-minify">
                {t("studio.minify")}
              </PaneButton>
            </>
          )}
          <PaneButton icon={<Download />} onClick={download} disabled={empty} testId="input-download">
            {t("workspace.download")}
          </PaneButton>
          <PaneButton icon={<Eraser />} onClick={() => onChange("")} disabled={empty || disabled} testId="input-clear">
            {t("studio.clear")}
          </PaneButton>
        </>
      }
    >
      <div
        className="contents"
        onPasteCapture={() => {
          pasted.current = true;
          // a paste that changes nothing must not format the next key press
          setTimeout(() => (pasted.current = false));
        }}
      >
        <CodeField
          id={`ws-input-${id}`}
          value={value}
          onChange={(text) => {
            onChange(pasted.current ? tidy(text) : text);
            pasted.current = false;
          }}
          language={language}
          placeholder={placeholder}
          errorLine={err?.line ?? null}
          disabled={disabled}
          aria-label={label}
          aria-describedby={err || tooLong ? `ws-input-${id}-note` : undefined}
        />
      </div>
      <AppFileInput
        ref={fileRef}
        className="hidden"
        accept=".txt,.json,.csv,.tsv,.xml,.yaml,.yml,.md,.html,.sql,.log,.js,.ts,text/*,application/json"
        onFiles={(files) => void onFile(files[0])}
      />
      {empty && !disabled && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-6 flex flex-wrap items-center justify-center gap-2 px-3"
          data-testid="input-empty-state"
        >
          {!hideUpload && (
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileRef.current?.click()}
              className="pointer-events-auto rounded-full px-3.5"
              data-testid="input-upload"
            >
              <FileUp aria-hidden="true" />
              {t("studio.upload")}
            </AppButton>
          )}
        </div>
      )}
      {(err || tooLong) && (
        <p
          id={`ws-input-${id}-note`}
          role="status"
          className="absolute inset-x-0 bottom-0 max-h-16 overflow-auto break-words border-t border-destructive/30 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive"
        >
          {tooLong ? t("studio.textTooLong") : t("studio.jsonError", { line: err?.line ?? 1, message: err?.message ?? "" })}
        </p>
      )}
    </PaneFrame>
  );
}
