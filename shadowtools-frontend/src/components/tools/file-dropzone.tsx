"use client";

import { DragEvent, KeyboardEvent, useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, RotateCcw, Trash2, UploadCloud } from "lucide-react";
import { AppButton } from "@/components/custom";
import { FilePreviewModal, isPreviewableFile, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

interface Props {
  label: string;
  accept: string[];
  max: number;
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  maxFileMb: number;
}

/** Click, keyboard (Enter/Space) and drag-and-drop file picker with ordering for multi-file tools. Validation messages are announced via aria-live. */
export function FileDropzone({ label, accept, max, files, onChange, disabled, maxFileMb }: Props) {
  // File & Archive Tools accept "*": any file type (the server still checks the real content)
  const anyType = accept.includes("*");
  const { t } = useOptionalI18n();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<FilePreviewTarget | null>(null);
  const multiple = max > 1;

  const add = (incoming: File[]) => {
    const problems: string[] = [];
    const ok: File[] = [];
    for (const f of incoming) {
      const ext = `.${f.name.split(".").pop()?.toLowerCase() ?? ""}`;
      if (!anyType && !accept.includes(ext)) problems.push(t("workspace.notSupported", { name: f.name, accept: accept.join(", ") }));
      else if (f.size === 0) problems.push(t("workspace.emptyFile", { name: f.name }));
      else if (f.size > maxFileMb * 1024 * 1024) problems.push(t("workspace.tooLarge", { name: f.name, mb: maxFileMb }));
      else ok.push(f);
    }
    const next = multiple ? [...files, ...ok] : ok.slice(0, 1);
    if (next.length > max) problems.push(t("workspace.tooManyFiles", { max }));
    setProblem(problems.length ? problems.join(" ") : null);
    onChange(next.slice(0, max));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!disabled) add(Array.from(e.dataTransfer.files));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inputRef.current?.click();
    }
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...files];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3.5">
      <div className="relative">
        {files.length > 0 && (
          <AppButton
            type="button"
            variant="secondary"
            size="sm"
            title={multiple ? t("workspace.clearAll") : t("workspace.clear")}
            aria-label={multiple ? t("workspace.clearAll") : t("workspace.clear")}
            className="absolute right-2.5 top-2.5 z-10 h-8 w-8 gap-0 bg-background/80 px-0 text-muted-foreground backdrop-blur-md hover:text-foreground sm:right-3 sm:top-3 sm:w-auto sm:gap-1.5 sm:px-3"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            disabled={disabled}
            onClick={() => onChange([])}
          >
            <span className="sr-only sm:not-sr-only">{multiple ? t("workspace.clearAll") : t("workspace.clear")}</span>
          </AppButton>
        )}
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label={`${label}: choose ${multiple ? "files" : "a file"} or drop here`}
          aria-describedby={`${inputId}-hint`}
          aria-disabled={disabled}
          onClick={() => !disabled && inputRef.current?.click()}
          onKeyDown={onKey}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-3.5 sm:px-6 sm:py-10",
            dragging ? "scale-[1.015] border-primary bg-primary/10 shadow-md ring-4 ring-primary/10" : "border-border/80 bg-muted/20 hover:border-primary/50 hover:bg-muted/35",
            disabled && "cursor-not-allowed opacity-60"
          )}
        >
          <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15 transition-transform duration-200 group-hover:scale-105", dragging && "scale-110 animate-pulse")}>
            <UploadCloud className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">{dragging ? t("workspace.dropHere") : multiple ? t("workspace.dropFiles") : t("workspace.dropOneFile")}</p>
            <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">
              {multiple
                ? t("workspace.hintMulti", { max, accept: anyType ? t("workspace.anyFileType") : accept.join(", "), mb: maxFileMb })
                : `${anyType ? t("workspace.anyFileType") : accept.join(", ")} · ${t("workspace.upToMb", { mb: maxFileMb })}`}
            </p>
          </div>
          <span className="mt-0.5 inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/80 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-2xs transition-colors group-hover:border-primary/40">
            {files.length > 0 && multiple ? t("workspace.addMore") : t("pdfMeta.selectFilesCta")}
          </span>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            className="sr-only"
            tabIndex={-1}
            accept={anyType ? undefined : accept.join(",")}
            multiple={multiple}
            disabled={disabled}
            onChange={(e) => {
              add(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <p role="alert" aria-live="polite" className={cn("text-sm text-destructive", !problem && "sr-only")}>{problem}</p>

      {files.length > 0 && (
        <div className="space-y-1" data-testid="file-queue">
          <p className="text-xs font-semibold text-foreground" aria-live="polite" data-testid="queue-summary">
            {t(files.length === 1 ? "workspace.filesReadyOne" : "workspace.filesReady", { count: files.length })}
            <span className="font-normal text-muted-foreground"> · {t("workspace.totalSize", { size: formatBytes(files.reduce((n, f) => n + f.size, 0)) })}</span>
          </p>
          <ul className="divide-y divide-border/50" aria-label="Selected files">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex flex-wrap items-start gap-3 py-3">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="truncate font-medium" title={f.name}>{f.name}</span>
                    <span className="text-xs text-muted-foreground">· {formatBytes(f.size)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {multiple && files.length > 1 && (
                    <>
                      <AppButton type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, -1)} disabled={disabled || i === 0} aria-label={`Move ${f.name} up`}><ArrowUp className="h-4 w-4" /></AppButton>
                      <AppButton type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, 1)} disabled={disabled || i === files.length - 1} aria-label={`Move ${f.name} down`}><ArrowDown className="h-4 w-4" /></AppButton>
                    </>
                  )}
                  {isPreviewableFile(f.name) && (
                    <AppButton type="button" variant="ghost" size="sm" title={t("nUp.previewFile")} aria-label={`Preview ${f.name}`}
                      className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5" leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => setPreviewTarget({ file: f, filename: f.name })}>
                      <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                    </AppButton>
                  )}
                  <AppButton type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onChange(files.filter((_, k) => k !== i))} disabled={disabled} aria-label={`Remove ${f.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </AppButton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <FilePreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}
