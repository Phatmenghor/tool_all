"use client";

/* Workbook picker with Basic/Advanced sample loaders and downloadable .xlsx fixture for Excel to YAML. */
import { Download } from "lucide-react";
import { useState } from "react";
import { AppAlert, AppButton } from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { XLSX_LIMIT } from "@/tools/client/xml/core/xlsx";
import { advancedConversionSamples, conversionSamples } from "@/tools/client/yaml/tools/convert-samples";
import { yamlSampleInput } from "@/tools/docs/yaml/sample-input";
import { mergeDefaults } from "../../lib/options";
import type { LayoutProps } from "../../lib/types";
import { enrichYamlField } from "./labels";

const workbooks = [conversionSamples["excel-to-yaml"], advancedConversionSamples["excel-to-yaml"]];
const buttonClass = "h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal text-xs font-medium [overflow-wrap:anywhere]";

function ExcelYamlInputPanel({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState(false);
  const rules = shape.files!;
  const { tool } = detail;
  const busy = runner.running || loadingSample;

  const prepareWorkbook = async (index: number, download = false) => {
    setSampleError(false);
    setLoadingSample(true);
    try {
      const fixture = workbooks[index];
      const input = await yamlSampleInput(fixture);
      const file = input.files?.[0];
      if (!file) throw new Error();
      if (download) {
        saveBlobAs(file, "sample-orders.xlsx");
      } else {
        session.setFiles([file]);
        session.setValues(mergeDefaults(detail.definition.options, { ...detail.presetOptions, ...fixture.options }));
      }
    } catch {
      setSampleError(true);
    } finally {
      setLoadingSample(false);
    }
  };

  const fields = shape.inlineFields.map((field) => enrichYamlField(field, tool.slug));

  return (
    <div className="min-w-0 space-y-4 [container-type:inline-size]">
      <div className="flex flex-wrap items-center gap-2" data-testid="examples-row" aria-busy={loadingSample}>
        <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          className={buttonClass}
          disabled={busy}
          onClick={() => void prepareWorkbook(0)}
          data-testid="workspace-try-example"
        >
          {kh ? "ឧទាហរណ៍មូលដ្ឋាន" : "Basic example"}
        </AppButton>
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          className={buttonClass}
          disabled={busy}
          onClick={() => void prepareWorkbook(1)}
        >
          {kh ? "ឧទាហរណ៍កម្រិតខ្ពស់" : "Advanced example"}
        </AppButton>
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          className={buttonClass}
          leftIcon={<Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          disabled={busy}
          onClick={() => void prepareWorkbook(0, true)}
        >
          {t("yamlTools.workspace.downloadSample")}
        </AppButton>
      </div>
      {sampleError && (
        <AppAlert variant="destructive" role="alert">
          {kh ? "មិនអាចបង្កើតឯកសារគំរូ Excel បានទេ។ សូមសាកល្បងម្តងទៀត។" : "Could not create the sample workbook. Try again."}
        </AppAlert>
      )}
      <FileDropzone
        label={kh ? "សៀវភៅបញ្ជី Excel (.xlsx)" : "Excel workbook (.xlsx)"}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={session.setFiles}
        disabled={busy}
        maxFileMb={XLSX_LIMIT / 1024 ** 2}
        testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
      />
      <OptionsForm fields={fields} values={session.values} onChange={session.setValues} disabled={busy} hideFieldExamples />
    </div>
  );
}

/** Custom file input panel for Excel to YAML. */
export function excelYamlInput(props: LayoutProps) {
  return <ExcelYamlInputPanel {...props} />;
}
