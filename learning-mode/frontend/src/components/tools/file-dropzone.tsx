"use client";

/** File dropzone component (tools area). */
import { DragEvent, KeyboardEvent, useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, RotateCcw, Trash2 } from "lucide-react";
import { AppAlert, AppButton, AppFileInput } from "@/components/custom";
import { AdminTestFilesModal } from "@/components/tools/admin-test-files-modal";
import { FilePreviewModal, isPreviewableFile, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { FileTypeTile, UploadDropArea } from "@/components/tools/upload-drop-area";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

/** True when the file's extension is listed (".png") or its MIME type matches an entry ("image/png" or "image/*"). */
function matchesAccept(file: File, ext: string, accept: string[]): boolean {
  const type = file.type.toLowerCase();
  return accept.some((a) => (a.startsWith(".") ? a === ext : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : a === type));
}

/** Formats a byte count as B / KB / MB. */
export const formatBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

interface Props {
  label: string;
  accept: string[];
  max: number;
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  maxFileMb: number;
  testPicker?: {
    categorySlug: string;
    toolSlug: string;
    toolName?: string;
  };
}

/** Click, keyboard (Enter/Space) and drag-and-drop file picker with ordering for multi-file tools. Validation messages are announced via aria-live. */
export function FileDropzone({ label, accept, max, files, onChange, disabled, maxFileMb, testPicker }: Props) {
  // "*" and "*/*" both mean any file type; the tool itself validates the real content
  const normalizedAccept = accept.map((a) => a.trim().toLowerCase()).filter(Boolean);
  const anyType = normalizedAccept.some((a) => a === "*" || a === "*/*");
  const useTestPicker = Boolean(testPicker);
  const { t } = useOptionalI18n();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<FilePreviewTarget | null>(null);
  const [testPickerOpen, setTestPickerOpen] = useState(false);
  const multiple = max > 1;

  const add = (incoming: File[]) => {
    const problems: string[] = [];
    const ok: File[] = [];
    for (const f of incoming) {
      const dot = f.name.lastIndexOf(".");
      const ext = dot > 0 ? f.name.slice(dot).toLowerCase() : "";
      if (!anyType && !matchesAccept(f, ext, normalizedAccept))
        problems.push(t("workspace.notSupported", { name: f.name, accept: normalizedAccept.join(", ") }));
      else if (f.size === 0) problems.push(t("workspace.emptyFile", { name: f.name }));
      else if (f.size > maxFileMb * 1024 * 1024) problems.push(t("workspace.tooLarge", { name: f.name, mb: maxFileMb }));
      else ok.push(f);
    }
    const next = multiple ? [...files, ...ok] : ok.length > 0 ? ok.slice(0, 1) : files;
    if (next.length > max) problems.push(t("workspace.tooManyFiles", { max }));
    setProblem(problems.length ? problems.join(" ") : null);
    onChange(next.slice(0, max));
  };

  const openPicker = () => {
    if (disabled) return;
    if (useTestPicker) setTestPickerOpen(true);
    else inputRef.current?.click();
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!disabled) add(Array.from(e.dataTransfer.files));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPicker();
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
        <UploadDropArea
          title={multiple ? t("workspace.uploadTitleMany") : t("workspace.uploadTitleOne")}
          cta={multiple ? t("workspace.chooseFilesBtn") : t("workspace.chooseFileBtn")}
          ariaLabel={`${label}: choose ${multiple ? "files" : "a file"} or drop here`}
          hint={
            multiple
              ? t("workspace.hintMulti", { max, accept: anyType ? t("workspace.anyFileType") : normalizedAccept.join(", "), mb: maxFileMb })
              : `${anyType ? t("workspace.anyFileType") : normalizedAccept.join(", ")} · ${t("workspace.upToMb", { mb: maxFileMb })}`
          }
          hintId={`${inputId}-hint`}
          compact={files.length > 0}
          compactTitle={multiple ? t("workspace.addMoreFiles") : t("workspace.replaceFile")}
          reserveRight={files.length > 0 && !dragging}
          dragging={dragging}
          disabled={disabled}
          onOpen={openPicker}
          onKeyDown={onKey}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <AppFileInput
            ref={inputRef}
            id={inputId}
            tabIndex={-1}
            accept={anyType ? undefined : normalizedAccept.join(",")}
            multiple={multiple}
            disabled={disabled}
            onFiles={add}
          />
        </UploadDropArea>
        {files.length > 0 && !dragging && (
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            title={t("workspace.clear")}
            aria-label={t("workspace.clear")}
            className="absolute right-4 top-1/2 h-[var(--control-md)] -translate-y-1/2 rounded-xl px-3 text-xs font-medium text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
          >
            <span className="sr-only sm:not-sr-only">{t("workspace.clear")}</span>
          </AppButton>
        )}
      </div>

      <AppAlert look="compact" aria-live="polite" className={cn("text-sm font-normal", !problem && "sr-only")}>
        {problem}
      </AppAlert>

      {files.length > 0 && (
        <div className="space-y-2.5" data-testid="file-queue">
          <p className="text-xs font-semibold text-foreground" aria-live="polite" data-testid="queue-summary">
            {t(files.length === 1 ? "workspace.filesReadyOne" : "workspace.filesReady", { count: files.length })}
            <span className="font-normal text-muted-foreground">
              {" "}
              · {t("workspace.totalSize", { size: formatBytes(files.reduce((n, f) => n + f.size, 0)) })}
            </span>
          </p>
          <ul className="space-y-2" aria-label={t("toolUi.selectedFiles")}>
            {files.map((f, i) => (
              <li
                key={`${f.name}-${i}`}
                className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background/60 p-2.5 transition-colors hover:border-border sm:p-3"
              >
                <FileTypeTile filename={f.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground" title={f.name}>
                    {f.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatBytes(f.size)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                  {multiple && files.length > 1 && (
                    <>
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="inline-flex h-[var(--control-sm)] w-[var(--control-sm)]"
                        onClick={() => move(i, -1)}
                        disabled={disabled || i === 0}
                        aria-label={t("toolAssist.moveUp", { name: f.name })}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </AppButton>
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="inline-flex h-[var(--control-sm)] w-[var(--control-sm)]"
                        onClick={() => move(i, 1)}
                        disabled={disabled || i === files.length - 1}
                        aria-label={t("toolAssist.moveDown", { name: f.name })}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </AppButton>
                    </>
                  )}
                  {isPreviewableFile(f.name) && (
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      title={t("nUp.previewFile")}
                      aria-label={t("toolAssist.previewName", { name: f.name })}
                      className="h-[var(--control-sm)] w-[var(--control-sm)] gap-0 rounded-lg px-0 sm:w-auto sm:gap-1.5 sm:px-3"
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => setPreviewTarget({ file: f, filename: f.name })}
                    >
                      <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                    </AppButton>
                  )}
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-[var(--control-sm)] w-[var(--control-sm)] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => onChange(files.filter((_, k) => k !== i))}
                    disabled={disabled}
                    aria-label={t("toolAssist.removeName", { name: f.name })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </AppButton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <FilePreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
      {useTestPicker && testPicker && (
        <AdminTestFilesModal
          open={testPickerOpen}
          onOpenChange={setTestPickerOpen}
          categorySlug={testPicker.categorySlug}
          toolSlug={testPicker.toolSlug}
          toolName={testPicker.toolName}
          accept={normalizedAccept}
          multiple={multiple}
          onSelectFiles={(picked) => add(picked)}
          onBrowseLocal={() => inputRef.current?.click()}
        />
      )}
    </div>
  );
}
