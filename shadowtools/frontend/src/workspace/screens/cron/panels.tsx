"use client";

import { AppButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { EditorOutputLayout } from "../../layouts/editor-output";
import { FormResultLayout } from "../../layouts/form-result";
import type { CodeLanguage, LayoutProps, ToolShape } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

// Earlier Cron definitions stored field help as description and descriptionKh.
function withHelp(field: OptionField & { description?: string; descriptionKh?: string }): OptionField {
  return {
    ...field,
    help: field.help?.trim() || field.description,
    helpKh: field.helpKh?.trim() || field.descriptionKh,
  };
}

function withFieldHelp(shape: ToolShape): ToolShape {
  return {
    ...shape,
    inputs: shape.inputs.map((input) => (input.kind === "field" ? { ...input, field: withHelp(input.field) } : input)),
    formFields: shape.formFields.map(withHelp),
    inlineFields: shape.inlineFields.map(withHelp),
    optionFields: shape.optionFields.map(withHelp),
  };
}

function CronEditorNotice({ examples, applyExample, runner, shape }: LayoutProps) {
  const { locale } = useOptionalI18n();
  const firstInput = shape.inputs[0];
  const field = firstInput?.kind === "field" ? firstInput.field : undefined;
  const help = locale === "kh" ? field?.helpKh || field?.help : field?.help;

  if (!help && examples.length === 0) return null;

  return (
    <div className="min-w-0 shrink-0 space-y-2 border-b border-border px-3 py-2">
      {help && <p className="max-h-16 overflow-y-auto break-words text-xs text-muted-foreground">{help}</p>}
      {examples.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="examples-row">
          {examples.map((example, index) => (
            <AppButton
              key={example.label}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs"
              disabled={runner.running}
              onClick={() => applyExample(index)}
            >
              {example.label}
            </AppButton>
          ))}
        </div>
      )}
    </div>
  );
}

export function CronEditorLayout(props: LayoutProps) {
  return (
    <EditorOutputLayout
      {...props}
      shape={withFieldHelp(props.shape)}
      onSample={props.examples.length > 0 ? null : props.onSample}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, inputNotice: (layoutProps) => <CronEditorNotice {...layoutProps} /> } }}
    />
  );
}

export function CronFormLayout(props: LayoutProps) {
  return <FormResultLayout {...props} shape={withFieldHelp(props.shape)} />;
}

const FILE_LANGUAGE = new Map<string, CodeLanguage>([
  ["csv", "csv"],
  ["html", "html"],
  ["json", "json"],
  ["md", "markdown"],
  ["ps1", "code"],
  ["sh", "code"],
  ["sql", "sql"],
  ["xml", "code"],
  ["yaml", "yaml"],
  ["yml", "yaml"],
]);

export function CronResultPane(props: LayoutProps) {
  const file = props.runner.output?.file;
  const extension = file?.name.split(".").pop()?.toLowerCase() ?? "";
  const outputLanguage = FILE_LANGUAGE.get(extension) ?? props.shape.outputLanguage;
  return <ResultPane {...props} shape={{ ...props.shape, outputLanguage }} />;
}
