"use client";

/* One text input: the code editor, an empty-state card with a sample and file upload, and the usual header actions. */
import { Braces, Eraser, FileUp, Minimize2, Sparkles } from "lucide-react";
import { AppButton, AppFileInput } from "@/components/custom";
import { useRef } from "react";
import { toast } from "sonner";
import { useOptionalI18n } from "@/context/i18n-provider";
import { jsonErrorLine, tryParseJson } from "../lib/json-views";
import type { CodeLanguage } from "../lib/types";
import { CodeEditor } from "../viewers/code-editor";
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
}: Props) {
  const { t } = useOptionalI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const isJson = language === "json";
  const err = isJson ? jsonErrorLine(value) : null;
  const empty = value.length === 0;
  const tooLong = value.length > maxChars;
  const parsed = isJson ? tryParseJson(value) : null;

  const reformat = (indent: number | undefined) => {
    if (!parsed?.ok) return;
    onChange(JSON.stringify(parsed.value, null, indent));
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
        empty && !disabled && (sample !== undefined || onSample) ? (
          <PaneButton
            icon={<Sparkles />}
            onClick={() => (onSample ? onSample() : onChange(sample ?? ""))}
            testId="input-try-sample"
            className="[&>span]:not-sr-only"
          >
            {t("studio.sample")}
          </PaneButton>
        ) : !hideUpload ? (
          <PaneButton icon={<FileUp />} onClick={() => fileRef.current?.click()} disabled={disabled} testId="input-upload">
            {t("studio.upload")}
          </PaneButton>
        ) : null
      }
      secondaryActions={
        <>
          {empty && !hideUpload && !disabled && (sample !== undefined || onSample) && (
            <PaneButton icon={<FileUp />} onClick={() => fileRef.current?.click()} testId="input-upload">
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
          <PaneButton icon={<Eraser />} onClick={() => onChange("")} disabled={empty || disabled} testId="input-clear">
            {t("studio.clear")}
          </PaneButton>
        </>
      }
    >
      <CodeEditor
        id={`ws-input-${id}`}
        value={value}
        onChange={onChange}
        language={language}
        placeholder={placeholder}
        errorLine={err?.line ?? null}
        disabled={disabled}
        aria-label={label}
        aria-describedby={err || tooLong ? `ws-input-${id}-note` : undefined}
      />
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
          className="absolute inset-x-0 bottom-0 truncate border-t border-destructive/30 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive"
        >
          {tooLong ? t("studio.textTooLong") : t("studio.jsonError", { line: err?.line ?? 1, message: err?.message ?? "" })}
        </p>
      )}
    </PaneFrame>
  );
}
