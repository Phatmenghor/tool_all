"use client";

import { DragEvent, KeyboardEvent, useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileText, Trash2, UploadCloud } from "lucide-react";
import { AppButton } from "@/components/custom";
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
    <div className="space-y-3">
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
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-10",
          dragging ? "scale-[1.01] border-primary bg-primary/5 shadow-sm" : "border-border/80 bg-muted/20 hover:border-primary/50 hover:bg-muted/40",
          disabled && "cursor-not-allowed opacity-60"
        )}
      >
        <UploadCloud className="h-9 w-9 text-primary" aria-hidden="true" />
        <p className="font-medium">{dragging ? t("workspace.dropHere") : multiple ? t("workspace.dropFiles") : t("workspace.dropOneFile")}</p>
        <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">
          {label} · {anyType ? t("workspace.anyFileType") : accept.join(", ")} · {t("workspace.upToMb", { mb: maxFileMb })}{multiple ? ` · ${t("workspace.maxFiles", { max })}` : ""}
        </p>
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

      <p role="alert" aria-live="polite" className={cn("text-sm text-destructive", !problem && "sr-only")}>{problem}</p>

      {files.length > 0 && (
        <ul className="divide-y rounded-lg border" aria-label="Selected files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 p-3">
              <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={f.name}>{f.name}</p>
                <p className="text-xs text-muted-foreground">{formatBytes(f.size)}</p>
              </div>
              {multiple && files.length > 1 && (
                <div className="flex">
                  <AppButton type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, -1)} disabled={disabled || i === 0} aria-label={`Move ${f.name} up`}><ArrowUp className="h-4 w-4" /></AppButton>
                  <AppButton type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, 1)} disabled={disabled || i === files.length - 1} aria-label={`Move ${f.name} down`}><ArrowDown className="h-4 w-4" /></AppButton>
                </div>
              )}
              <AppButton type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onChange(files.filter((_, k) => k !== i))} disabled={disabled} aria-label={`Remove ${f.name}`}>
                <Trash2 className="h-4 w-4" />
              </AppButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
