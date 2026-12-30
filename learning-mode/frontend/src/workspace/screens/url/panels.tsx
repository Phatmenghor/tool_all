"use client";

import { AppButton } from "@/components/custom";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { BULK_LIFETIME_HELP } from "@/tools/client/url/core/fields";
import type { Pair } from "@/tools/client/url/core/spec";
import { EditorOutputLayout } from "../../layouts/editor-output";
import { FormResultLayout } from "../../layouts/form-result";
import type { CodeLanguage, LayoutProps, ToolShape } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

const SHORT_LINK_LABELS: Record<string, Pair> = {
  alias: ["Custom alias", "ឈ្មោះកាត់ផ្ទាល់ខ្លួន"],
  expiresAt: ["Expiry date and time", "កាលបរិច្ឆេទ និងម៉ោងផុតកំណត់"],
  expiresInMinutes: ["Lifetime in minutes", "រយៈពេលគិតជានាទី"],
  password: ["Link password", "ពាក្យសម្ងាត់សម្រាប់តំណ"],
  manageToken: ["Manage token", "ថូខឹនសម្រាប់គ្រប់គ្រងតំណ"],
  delete: ["Delete the link", "លុបតំណ"],
  confirmDelete: ["Confirm permanent deletion", "បញ្ជាក់ការលុបជាអចិន្ត្រៃយ៍"],
};

type SeedField = OptionField & { description?: string; descriptionKh?: string };

// URL seed definitions use description and descriptionKh where the shared controls expect help.
function withFieldHelp(shape: ToolShape, labels: Record<string, Pair> = {}, help: Record<string, Pair> = {}): ToolShape {
  const present = (field: SeedField): OptionField => {
    const label = labels[field.name];
    const hint = help[field.name];
    return {
      ...field,
      label: label?.[0] ?? field.label,
      labelKh: label?.[1] ?? field.labelKh,
      help: hint?.[0] ?? (field.help?.trim() || field.description),
      helpKh: hint?.[1] ?? (field.helpKh?.trim() || field.descriptionKh),
    };
  };
  return {
    ...shape,
    inputs: shape.inputs.map((input) => {
      if (input.kind !== "field") return input;
      const field = present(input.field);
      if (field.name !== "input") {
        field.placeholder ||= field.help;
        field.placeholderKh ||= field.helpKh;
      }
      return { ...input, field };
    }),
    formFields: shape.formFields.map(present),
    inlineFields: shape.inlineFields.map(present),
    optionFields: shape.optionFields.map(present),
  };
}

function UrlEditorNotice({ shape, examples, applyExample, runner }: LayoutProps) {
  const { locale } = useOptionalI18n();
  const main = shape.inputs.find((input) => input.kind === "field" && input.field.name === "input");
  const field = main?.kind === "field" ? main.field : undefined;
  const help = locale === "kh" ? field?.helpKh || field?.help : field?.help;

  if (!help && examples.length === 0) return null;
  return (
    <div className="min-w-0 shrink-0 space-y-2 border-b border-border px-3 py-2">
      {help && <p className="max-h-16 overflow-y-auto break-words text-xs text-muted-foreground">{help}</p>}
      {examples.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="examples-row">
          {examples.map((example, index) => (
            <AppButton
              key={index}
              type="button"
              variant="outline"
              size="sm"
              disabled={runner.running}
              className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs"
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

export function UrlEditorLayout(props: LayoutProps) {
  const bulk = props.detail.tool.slug === "bulk-url-shortener";
  const shape = withFieldHelp(
    props.shape,
    bulk ? { ...SHORT_LINK_LABELS, input: ["URLs to shorten", "URL ដែលត្រូវបង្រួម"] } : {},
    bulk ? { expiresInMinutes: BULK_LIFETIME_HELP } : {},
  );
  return (
    <EditorOutputLayout
      {...props}
      shape={shape}
      onSample={props.examples.length > 0 ? null : props.onSample}
      applyExample={(index) => {
        props.applyExample(index);
        if (shape.inputs[0]?.kind === "field") props.session.setText("");
      }}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, inputNotice: UrlEditorNotice } }}
    />
  );
}

export function UrlFormLayout(props: LayoutProps) {
  return <FormResultLayout {...props} shape={withFieldHelp(props.shape)} />;
}

const SHORT_CODE_INPUTS = new Set(["short-url-management", "short-url-click-analytics", "short-url-expiration-checker"]);

function LinkManagementFields({ shape, session, runner }: LayoutProps) {
  const common = { values: session.values, onChange: session.setValues, disabled: runner.running, hideFieldExamples: true };
  return (
    <div className="space-y-4">
      <OptionsForm {...common} fields={shape.formFields.filter((field) => field.name !== "delete" && field.name !== "confirmDelete")} />
      <div className="space-y-3 border-t border-border pt-4">
        {shape.formFields
          .filter((field) => field.name === "delete" || field.name === "confirmDelete")
          .map((field) => (
            <OptionsForm key={field.name} {...common} fields={[field]} />
          ))}
      </div>
    </div>
  );
}

export function UrlCompactFormLayout(props: LayoutProps) {
  const { detail, session, screen, applyExample } = props;
  const slug = detail.tool.slug;
  const reference = props.shape.outputLanguage === "markdown";
  const inputLabel: Pair = reference
    ? ["Filter sections", "ត្រងផ្នែក"]
    : SHORT_CODE_INPUTS.has(slug)
      ? ["Short link or code", "តំណខ្លី ឬកូដ"]
      : slug === "short-url-alias-validator"
        ? ["Custom alias", "ឈ្មោះកាត់ផ្ទាល់ខ្លួន"]
        : ["Destination URL", "URL គោលដៅ"];
  const shape = withFieldHelp(props.shape, reference ? { input: inputLabel } : { ...SHORT_LINK_LABELS, input: inputLabel });
  shape.formFields = shape.formFields.map((field) => (field.name === "input" ? { ...field, type: "text" } : field));

  return (
    <FormResultLayout
      {...props}
      shape={shape}
      session={{
        ...session,
        setValues: (values) => {
          session.setText("");
          session.setValues(values);
        },
      }}
      applyExample={(index) => {
        applyExample(index);
        // The host fills both text and form values. This form edits only options.input.
        session.setText("");
      }}
      screen={slug === "short-url-management" ? { ...screen, panels: { ...screen?.panels, input: LinkManagementFields } } : screen}
    />
  );
}

const RESULT_LANGUAGES = new Map<string, CodeLanguage>([
  ["application/json", "json"],
  ["text/csv", "csv"],
  ["text/html", "html"],
  ["text/markdown", "markdown"],
  ["application/yaml", "yaml"],
  ["text/yaml", "yaml"],
]);

export function UrlResultPane(props: LayoutProps) {
  const mime = props.runner.output?.file?.mime.split(";", 1)[0] ?? "";
  const outputLanguage = RESULT_LANGUAGES.get(mime) ?? props.shape.outputLanguage;
  return <ResultPane {...props} shape={{ ...props.shape, outputLanguage }} />;
}
