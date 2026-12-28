"use client";

/* Workspace layouts and result pane for UUID & ID Generators: localized examples, honesty notices, field help and dynamic highlighting. */
import { AppButton } from "@/components/custom";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { EditorOutputLayout } from "../../layouts/editor-output";
import { FormResultLayout } from "../../layouts/form-result";
import type { CodeLanguage, LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";
import { enrichUuidShape } from "./labels";
import { UuidNoticeBanner } from "./notices";

/** Top strip above UUID editor inputs: honesty notice (when applicable), localized input guidance and Basic/Advanced examples. */
function UuidEditorNotice({ detail, examples, applyExample, runner, shape }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const firstInput = shape.inputs[0];
  const field = firstInput?.kind === "field" ? firstInput.field : undefined;
  const help = locale === "kh" ? field?.helpKh || field?.help : field?.help;

  return (
    <>
      <UuidNoticeBanner slug={detail.tool.slug} />
      {(help || examples.length > 0) && (
        <div className="min-w-0 shrink-0 space-y-2 border-b border-border px-3 py-2">
          {help && <p className="max-h-16 overflow-y-auto break-words text-xs text-muted-foreground">{help}</p>}
          {examples.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" data-testid="examples-row">
              <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>
              {examples.map((example, index) => (
                <AppButton
                  key={`${index}-${example.label}`}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs font-medium"
                  disabled={runner.running}
                  onClick={() => applyExample(index)}
                >
                  {example.label}
                </AppButton>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** Editor layout for UUID tools: enriches field labels/help and surfaces both localized examples alongside honesty notices. */
export function UuidEditorLayout(props: LayoutProps) {
  return (
    <EditorOutputLayout
      {...props}
      shape={enrichUuidShape(props.shape)}
      onSample={props.examples.length > 0 ? null : props.onSample}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, inputNotice: (layoutProps) => <UuidEditorNotice {...layoutProps} /> } }}
    />
  );
}

/** Form body for UUID generator/calculator tools: renders the inline honesty notice above the shared OptionsForm. */
function UuidFormInput({ detail, shape, session, runner }: LayoutProps) {
  return (
    <div className="space-y-4">
      <UuidNoticeBanner slug={detail.tool.slug} inline />
      <OptionsForm
        fields={shape.formFields}
        values={session.values}
        onChange={session.setValues}
        disabled={runner.running && !shape.live}
        hideFieldExamples
      />
    </div>
  );
}

/** Form layout for UUID tools: enriches field labels/help and renders honesty banners inside the form pane. */
export function UuidFormLayout(props: LayoutProps) {
  return (
    <FormResultLayout
      {...props}
      shape={enrichUuidShape(props.shape)}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, input: UuidFormInput } }}
    />
  );
}

const RESULT_MIME_LANGUAGE = new Map<string, CodeLanguage>([
  ["application/json", "json"],
  ["application/x-ndjson", "json"],
  ["text/csv", "csv"],
  ["application/sql", "sql"],
]);

const RESULT_EXT_LANGUAGE = new Map<string, CodeLanguage>([
  ["json", "json"],
  ["ndjson", "json"],
  ["jsonl", "json"],
  ["csv", "csv"],
  ["sql", "sql"],
  ["ts", "typescript"],
  ["js", "code"],
  ["mjs", "code"],
  ["cjs", "code"],
  ["java", "code"],
  ["py", "code"],
  ["cs", "code"],
  ["kt", "code"],
  ["go", "code"],
  ["rs", "code"],
  ["php", "code"],
  ["rb", "code"],
  ["swift", "code"],
  ["dart", "code"],
]);

/** Derives result syntax highlighting from the emitted file MIME type and extension, falling back to the screen default. */
export function resolveUuidOutputLanguage(file: { name?: string; mime?: string } | undefined, fallback: CodeLanguage): CodeLanguage {
  const mime = file?.mime?.split(";")[0]?.trim().toLowerCase() ?? "";
  const byMime = RESULT_MIME_LANGUAGE.get(mime);
  if (byMime) return byMime;
  const rawName = file?.name?.trim().toLowerCase() ?? "";
  const baseName = rawName.split("/").pop() ?? rawName;
  const ext = baseName.includes(".") ? (baseName.split(".").pop() ?? "") : "";
  return RESULT_EXT_LANGUAGE.get(ext) ?? fallback;
}

/** Result pane for UUID tools: aligns syntax highlighting and Diff detection with the actual output format. */
export function UuidResultPane(props: LayoutProps) {
  const outputLanguage = resolveUuidOutputLanguage(props.runner.output?.file, props.shape.outputLanguage);
  return <ResultPane {...props} shape={{ ...props.shape, outputLanguage }} />;
}
