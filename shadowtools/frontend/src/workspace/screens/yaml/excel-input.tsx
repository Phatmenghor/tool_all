"use client";

/* File input panel for Excel to YAML with a one-click built-in sample workbook. */
import { Download, Sparkles } from "lucide-react";
import { useState } from "react";
import { AppButton } from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { conversionSamples } from "@/tools/client/yaml/tools/convert-samples";
import { MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import type { LayoutProps } from "../../lib/types";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function buildSampleWorkbook(): Promise<File> {
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  const sample = conversionSamples["excel-to-yaml"];
  for (const sheet of sample.workbook?.sheets ?? []) {
    book.addWorksheet(sheet.name).addRows(sheet.rows);
  }
  const bytes = new Uint8Array(await book.xlsx.writeBuffer());
  return new File([bytes], "sample-orders.xlsx", { type: XLSX_MIME });
}

function ExcelYamlInputPanel({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { t } = useOptionalI18n();
  const [loadingSample, setLoadingSample] = useState(false);
  const rules = shape.files!;
  const { tool } = detail;

  const loadSample = async () => {
    setLoadingSample(true);
    try {
      const file = await buildSampleWorkbook();
      session.setFiles([file]);
      session.setValues({ ...session.values, sheet: 1, header: true });
    } finally {
      setLoadingSample(false);
    }
  };

  const downloadSample = async () => {
    setLoadingSample(true);
    try {
      const file = await buildSampleWorkbook();
      saveBlobAs(file, file.name);
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" data-testid="examples-row">
        <AppButton
          bare
          type="button"
          disabled={runner.running || loadingSample}
          onClick={() => void loadSample()}
          data-testid="workspace-try-example"
          className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-xs font-medium text-primary outline-none hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {t("studio.trySample")}
        </AppButton>
        <AppButton
          bare
          type="button"
          disabled={runner.running || loadingSample}
          onClick={() => void downloadSample()}
          className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 px-3 text-xs font-medium text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          {t("yamlTools.workspace.downloadSample")}
        </AppButton>
      </div>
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
      {shape.inlineFields.length > 0 && (
        <OptionsForm
          fields={shape.inlineFields}
          values={session.values}
          onChange={session.setValues}
          disabled={runner.running}
          hideFieldExamples
        />
      )}
    </div>
  );
}

export function excelYamlInput(props: LayoutProps) {
  return <ExcelYamlInputPanel {...props} />;
}
