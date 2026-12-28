"use client";

import { useEffect, useState } from "react";
import { AppButton } from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { LIMITS } from "@/tools/client/encoding/core/bytes";
import type { EncTool } from "@/tools/client/encoding/core/spec";
import { sampleInput } from "@/tools/docs/encoding/example-output";
import { EditorOutputLayout } from "../../layouts/editor-output";
import { FileBatchLayout } from "../../layouts/file-batch";
import { FormResultLayout } from "../../layouts/form-result";
import { mergeDefaults } from "../../lib/options";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";
import { encodingField, PASTE_TEXT } from "./fields";

function presentFields({ shape }: LayoutProps) {
  return {
    ...shape,
    inputs: shape.inputs.map((input) => (input.kind === "field" ? { ...input, field: encodingField(input.field) } : input)),
    inlineFields: shape.inlineFields.map((field) =>
      encodingField(
        field,
        field.name === "input"
          ? PASTE_TEXT
          : shape.layout === "file-batch" && field.name === "level"
            ? { label: "Compression level", labelKh: "កម្រិតបង្ហាប់" }
            : undefined,
      ),
    ),
    optionFields: shape.optionFields.map((field) => encodingField(field)),
    formFields: shape.formFields.map((field) =>
      encodingField(field, field.name === "input" ? { type: "text", label: "Filter characters", labelKh: "ត្រងតួអក្សរ" } : undefined),
    ),
  };
}

function ExampleButtons({ labels, disabled, apply }: { labels: string[]; disabled: boolean; apply: (i: number) => void }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      {labels.map((label, index) => (
        <AppButton
          key={index}
          type="button"
          size="sm"
          variant="outline"
          className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words"
          onClick={() => apply(index)}
          disabled={disabled}
        >
          {label}
        </AppButton>
      ))}
    </div>
  );
}

function EditorExamples({ examples, applyExample, runner }: LayoutProps) {
  if (!examples.length) return null;
  return (
    <div className="shrink-0 border-b border-border px-3 py-2">
      <ExampleButtons labels={examples.map((example) => example.label)} apply={applyExample} disabled={runner.running} />
    </div>
  );
}

function applyFieldExample(props: LayoutProps, index: number) {
  if (props.runner.running) return;
  props.applyExample(index);
  // Encoding text engines prefer session.text. Their textarea and compact form edit options.input.
  if (props.shape.inputs[0]?.id === "field:input") props.session.setText("");
}

export function EncodingEditorLayout(props: LayoutProps) {
  const shape = presentFields(props);
  return (
    <EditorOutputLayout
      {...props}
      shape={shape}
      onSample={props.examples.length ? null : props.onSample}
      applyExample={(index) => applyFieldExample(props, index)}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, inputNotice: EditorExamples } }}
    />
  );
}

export function EncodingFormLayout(props: LayoutProps) {
  return <FormResultLayout {...props} shape={presentFields(props)} applyExample={(index) => applyFieldExample(props, index)} />;
}

function FileInput({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { locale, t } = useOptionalI18n();
  const kh = locale === "kh";
  const { tool } = detail;
  const { accept, max } = shape.files!;
  const [samples, setSamples] = useState<EncTool["samples"]>();
  useEffect(() => {
    let active = true;
    // The host has already loaded the encoding engine chunk by the time this panel mounts.
    void import("@/tools/client/encoding").then(({ ENCODING_TOOLS }) => {
      if (active) setSamples(ENCODING_TOOLS[tool.slug]?.samples);
    });
    return () => {
      active = false;
    };
  }, [tool.slug]);

  const applySample = (index: number) => {
    const sample = samples?.[index];
    if (!sample) return;
    const input = sampleInput(sample);
    session.setText("");
    session.setValues(mergeDefaults(detail.definition.options, { ...detail.presetOptions, ...input.options }));
    session.setFiles(input.files ?? []);
  };

  const hasFile = session.files.length > 0;
  const canPaste = shape.inlineFields.some(({ name }) => name === "input");
  const fields = shape.inlineFields.filter(({ name }) => {
    if (canPaste && hasFile && ["input", "inputFormat", "fileName"].includes(name)) return false;
    return name !== "level" || session.values.source === "raw";
  });

  return (
    <div className="min-w-0 space-y-4 [container-type:inline-size]">
      {samples && (
        <ExampleButtons
          labels={kh ? ["ឧទាហរណ៍មូលដ្ឋាន", "ឧទាហរណ៍កម្រិតខ្ពស់"] : ["Basic example", "Advanced example"]}
          apply={applySample}
          disabled={runner.running}
        />
      )}
      <FileDropzone
        label={t("workspace.selectAFile")}
        accept={accept}
        max={max}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running}
        maxFileMb={LIMITS.fileBytes / 1024 ** 2}
        testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
      />
      {canPaste && hasFile && (
        <p className="text-xs text-muted-foreground">{kh ? "ដកឯកសារចេញ ដើម្បីបិទភ្ជាប់ទិន្នន័យជំនួស។" : "Remove the file to paste data instead."}</p>
      )}
      {fields.length > 0 && (
        <OptionsForm fields={fields} values={session.values} onChange={session.setValues} disabled={runner.running} hideFieldExamples />
      )}
    </div>
  );
}

export function EncodingFileLayout(props: LayoutProps) {
  const { locale } = useOptionalI18n();
  const shape = presentFields(props);
  const paste = shape.inlineFields.find(({ name }) => name === "input");
  const hasFile = props.session.files.length > 0;
  const hasPaste = String(props.session.values.input ?? "").trim().length > 0;
  const missingInput = paste && !hasFile && !hasPaste;
  const reason =
    props.runner.reason ??
    (missingInput ? (locale === "kh" ? "ជ្រើសឯកសារ ឬបិទភ្ជាប់ទិន្នន័យដើម្បីដំណើរការ។" : "Choose a file or paste data to run.") : null);
  const { output } = props.runner;
  const showText = typeof output?.file?.content === "string" && typeof output.text === "string" && !output.items?.length;
  return (
    <FileBatchLayout
      {...props}
      shape={paste && !hasFile ? { ...shape, inputs: [{ id: "field:input", kind: "field", field: paste }] } : shape}
      runner={{ ...props.runner, reason }}
      screen={{
        ...props.screen,
        panels: {
          ...props.screen?.panels,
          input: (inputProps) => <FileInput {...inputProps} />,
          output: showText ? (outputProps) => <ResultPane {...outputProps} /> : undefined,
        },
      }}
    />
  );
}
