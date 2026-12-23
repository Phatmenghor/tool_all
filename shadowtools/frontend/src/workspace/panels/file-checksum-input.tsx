"use client";

/* File Checksum Verifier: the checksum you expect is the second input (a long text, required), so it sits under the dropzone instead of inside the Options popover. */
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { MAX_LOCAL_FILE_MB } from "../layouts/file-batch";
import type { LayoutProps } from "../lib/types";

/** File input that shows the checksum of the chosen file. */
export function FileChecksumInput({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { t } = useOptionalI18n();
  const rules = shape.files!;
  const { tool } = detail;
  const expected = (detail.definition.options ?? []).filter((f) => f.name === "expected");
  return (
    <>
      <FileDropzone
        label={rules.label || t("workspace.selectLocalFile", { accept: rules.accept.join(", ") })}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running}
        maxFileMb={MAX_LOCAL_FILE_MB}
        testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
      />
      <OptionsForm fields={expected} values={session.values} onChange={session.setValues} disabled={runner.running} hideFieldExamples />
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
