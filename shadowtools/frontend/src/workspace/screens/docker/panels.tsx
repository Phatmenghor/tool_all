"use client";

/* Workspace panels for Docker tools: two-example bar above editor inputs and dynamic result syntax highlighting from output MIME/filename. */
import { AppButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { EditorOutputLayout } from "../../layouts/editor-output";
import type { CodeLanguage, LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

/** Bilingual example switcher shown above Docker editor inputs so both Basic and Advanced samples are one click away. */
function DockerExamples({ examples, applyExample, runner }: LayoutProps) {
  const { t } = useOptionalI18n();
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2" data-testid="examples-row">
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
  );
}

/** Editor layout for Docker tools: replaces the single empty-state sample button with the full example bar when 2+ examples exist. */
export function DockerEditorLayout(props: LayoutProps) {
  if (props.examples.length < 2) return <EditorOutputLayout {...props} />;
  return (
    <EditorOutputLayout
      {...props}
      onSample={null}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, inputNotice: DockerExamples } }}
    />
  );
}

const RESULT_MIME_LANGUAGE = new Map<string, CodeLanguage>([
  ["application/json", "json"],
  ["application/yaml", "yaml"],
  ["application/x-yaml", "yaml"],
  ["text/yaml", "yaml"],
  ["text/markdown", "markdown"],
  ["text/x-shellscript", "code"],
  ["application/x-sh", "code"],
  ["text/x-powershell", "code"],
  ["text/csv", "csv"],
  ["text/html", "html"],
]);

const RESULT_EXT_LANGUAGE = new Map<string, CodeLanguage>([
  ["json", "json"],
  ["yaml", "yaml"],
  ["yml", "yaml"],
  ["md", "markdown"],
  ["markdown", "markdown"],
  ["sh", "code"],
  ["bash", "code"],
  ["ps1", "code"],
  ["cmd", "code"],
  ["bat", "code"],
  ["tf", "code"],
  ["hcl", "code"],
  ["service", "code"],
  ["conf", "code"],
  ["ini", "code"],
  ["toml", "code"],
  ["mmd", "code"],
  ["dockerfile", "code"],
  ["csv", "csv"],
  ["html", "html"],
  ["htm", "html"],
  ["sql", "sql"],
]);

/** Derives the syntax-highlighting language from the emitted file MIME type and name, falling back to the screen default. */
export function resolveDockerOutputLanguage(file: { name?: string; mime?: string } | undefined, fallback: CodeLanguage): CodeLanguage {
  const mime = file?.mime?.split(";")[0]?.trim().toLowerCase() ?? "";
  const byMime = RESULT_MIME_LANGUAGE.get(mime);
  if (byMime) return byMime;
  const rawName = file?.name?.trim().toLowerCase() ?? "";
  const baseName = rawName.split("/").pop() ?? rawName;
  if (baseName === "dockerfile" || baseName === "jenkinsfile" || baseName.endsWith(".dockerfile")) return "code";
  const ext = baseName.includes(".") ? (baseName.split(".").pop() ?? "") : "";
  return RESULT_EXT_LANGUAGE.get(ext) ?? fallback;
}

/** Result pane for Docker tools: keeps syntax highlighting and diff detection aligned with the actual output format. */
export function DockerResultPane(props: LayoutProps) {
  const outputLanguage = resolveDockerOutputLanguage(props.runner.output?.file, props.shape.outputLanguage);
  return <ResultPane {...props} shape={{ ...props.shape, outputLanguage }} />;
}
