"use client";

/* Workspace layouts for YAML editor, form and file tools with bilingual field enrichment and inline examples. */
import { AppButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { YAML_PROFILE_DOCS } from "@/tools/docs/yaml/profiles";
import { EditorOutputLayout } from "../../layouts/editor-output";
import { FileBatchLayout } from "../../layouts/file-batch";
import { FormResultLayout } from "../../layouts/form-result";
import type { LayoutProps } from "../../lib/types";
import { enrichYamlShape } from "./labels";
import { YamlProfileNotice } from "./profile-notice";

function YamlEditorNotice({ detail, examples, applyExample, runner }: LayoutProps) {
  const { t } = useOptionalI18n();
  const slug = detail.tool.slug;
  if (!examples.length && !YAML_PROFILE_DOCS[slug]) return null;

  return (
    <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 border-b border-border/60 px-3 py-2" data-testid="examples-row">
      {examples.length > 0 && <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>}
      {examples.map(({ label }, index) => (
        <AppButton
          key={index}
          type="button"
          variant="outline"
          size="sm"
          className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal text-xs font-medium [overflow-wrap:anywhere]"
          data-testid={index === 0 ? "input-try-sample" : undefined}
          disabled={runner.running}
          onClick={() => applyExample(index)}
        >
          {label}
        </AppButton>
      ))}
      <YamlProfileNotice slug={slug} />
    </div>
  );
}

/** Editor layout for YAML tools with enriched bilingual labels, inline examples and bounded-profile help. */
export function YamlEditorLayout(props: LayoutProps) {
  return (
    <EditorOutputLayout
      {...props}
      shape={enrichYamlShape(props.shape, props.detail.tool.slug)}
      onSample={props.examples.length ? null : props.onSample}
      applyExample={(index) => {
        props.applyExample(index);
        // Report engines read session.text before the source field. Keep subsequent edits authoritative.
        if (props.shape.inputs[0]?.id === "field:source") props.session.setText("");
      }}
      screen={{ ...props.screen, panels: { ...props.screen?.panels, inputNotice: YamlEditorNotice } }}
    />
  );
}

/** Form layout for YAML generators and reference tools with enriched bilingual labels and guarded example buttons. */
export function YamlFormLayout(props: LayoutProps) {
  return (
    <FormResultLayout
      {...props}
      shape={enrichYamlShape(props.shape, props.detail.tool.slug)}
      applyExample={(index) => {
        if (!props.runner.running) props.applyExample(index);
      }}
    />
  );
}

/** File layout for Excel to YAML with enriched bilingual worksheet and header controls. */
export function YamlFileLayout(props: LayoutProps) {
  return <FileBatchLayout {...props} shape={enrichYamlShape(props.shape, props.detail.tool.slug)} />;
}
