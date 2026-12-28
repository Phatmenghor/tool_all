"use client";

import { AppButton } from "@/components/custom";
import { EditorOutputLayout } from "../../layouts/editor-output";
import type { CodeLanguage, LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

function GitExamples({ examples, applyExample, runner }: LayoutProps) {
  return (
    <div className="flex shrink-0 flex-wrap gap-2 border-b border-border px-3 py-2" data-testid="examples-row">
      {examples.map((example, index) => (
        <AppButton
          key={index}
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
  );
}

export function GitEditorLayout(props: LayoutProps) {
  if (props.examples.length < 2) return <EditorOutputLayout {...props} />;
  return (
    <EditorOutputLayout
      {...props}
      onSample={null}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, inputNotice: GitExamples } }}
    />
  );
}

const RESULT_LANGUAGE = new Map<string, CodeLanguage>([
  ["application/json", "json"],
  ["application/yaml", "yaml"],
  ["text/csv", "csv"],
  ["text/html", "html"],
  ["text/markdown", "markdown"],
  ["text/yaml", "yaml"],
]);

const FILE_LANGUAGE = new Map<string, CodeLanguage>([
  ["md", "markdown"],
  ["ps1", "code"],
  ["sh", "code"],
  ["yaml", "yaml"],
  ["yml", "yaml"],
]);

export function GitResultPane(props: LayoutProps) {
  const file = props.runner.output?.file;
  const extension = file?.name.split(".").pop()?.toLowerCase() ?? "";
  const outputLanguage = RESULT_LANGUAGE.get(file?.mime ?? "") ?? FILE_LANGUAGE.get(extension) ?? props.shape.outputLanguage;
  return <ResultPane {...props} shape={{ ...props.shape, outputLanguage }} />;
}
