"use client";

/* Editor on the left, result on the right. For tools that read text and write text: the JSON, developer, text and CSV families. */
import { useEffect, useRef, useState } from "react";
import { OptionsForm } from "@/components/tools/options-form";
import { ToolAssist, hasToolAssist } from "@/components/tools/tool-assist";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ROUTES } from "@/constants/app-routes/routes";
import { toolBackPath } from "@/lib/category-path";
import { outputLabelOf } from "../lib/labels";
import type { LayoutProps } from "../lib/types";
import { InputEditor } from "../panels/input-editor";
import { ResultPane } from "../panels/result-pane";
import { RunBar } from "../panels/run-bar";
import { StatusContent } from "../panels/status-content";
import { ToolbarControls } from "../panels/toolbar";
import { WorkspaceShell, type MobilePane } from "../shell/workspace-shell";
import { MAX_TEXT } from "../hooks/use-tool-runner";
import { useMediaQuery, MOBILE_QUERY } from "../hooks/use-media-query";

/** Layout with a text editor on the left and the result on the right. */
export function EditorOutputLayout(props: LayoutProps) {
  const { detail, engine, shape, session, runner, screen, onSample } = props;
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const ws = detail.definition.workspace;
  const dbLabel = (kh && ws?.inputLabelKh?.trim() ? ws.inputLabelKh : ws?.inputLabelEn?.trim()) || null;
  const dbPlaceholder = (kh && ws?.inputPlaceholderKh?.trim() ? ws.inputPlaceholderKh : ws?.inputPlaceholderEn?.trim()) || null;

  const mobile = useMediaQuery(MOBILE_QUERY);
  const [mobilePane, setMobilePane] = useState<MobilePane>("input");
  // On a phone, a finished manual run jumps to the result.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (mobile && wasRunning.current && !runner.running && runner.output && !shape.live) setMobilePane("output");
    wasRunning.current = runner.running;
  }, [mobile, runner.running, runner.output, shape.live]);

  const inputLabel = (i: number) => {
    const spec = shape.inputs[i];
    if (!spec) return t("studio.input");
    if (spec.kind === "field") return (kh && spec.field.labelKh?.trim() ? spec.field.labelKh : spec.field.label) || t("studio.input");
    return dbLabel ?? engine.inputLabel ?? t("studio.input");
  };

  const CustomInput = screen?.panels?.input;
  const CustomOutput = screen?.panels?.output;
  const assist = hasToolAssist(detail.tool.slug) ? (
    <div className="shrink-0 overflow-auto border-b border-border/60 p-3" data-testid="tool-assist">
      <ToolAssist
        slug={detail.tool.slug}
        fieldNames={(detail.definition.options ?? []).map((f) => f.name)}
        files={session.files}
        values={session.values}
        onChange={session.setValues}
        disabled={runner.running}
      />
    </div>
  ) : null;

  const input = (
    <div className="flex h-full min-h-0 flex-col">
      {screen?.panels?.inputNotice?.(props)}
      {assist}
      {shape.inlineFields.length > 0 && (
        <div className="shrink-0 border-b border-border/60 p-3" data-testid="inline-fields">
          <OptionsForm
            fields={shape.inlineFields}
            values={session.values}
            onChange={session.setValues}
            disabled={runner.running && !shape.live}
            hideFieldExamples
          />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col divide-y divide-border/60 overflow-y-auto">
        {CustomInput
          ? CustomInput(props)
          : shape.inputs.map((spec, i) => (
              <div key={spec.id} className="min-h-[7rem] flex-1">
                <InputEditor
                  id={spec.id.replace(/[^a-z0-9-]/gi, "-")}
                  label={inputLabel(i)}
                  value={session.inputText(spec.id)}
                  onChange={(v) => session.setInputText(spec.id, v)}
                  language={(spec.kind === "field" ? screen?.fieldLanguages?.[spec.field.name] : undefined) ?? shape.inputLanguage}
                  placeholder={
                    spec.kind === "field"
                      ? kh && spec.field.placeholderKh?.trim()
                        ? spec.field.placeholderKh
                        : spec.field.placeholder
                      : (dbPlaceholder ?? engine.inputPlaceholder ?? t("workspace.inputPlaceholder"))
                  }
                  onSample={i === 0 ? (onSample ?? undefined) : undefined}
                  maxChars={MAX_TEXT}
                  disabled={runner.running && !shape.live}
                />
              </div>
            ))}
      </div>
      {(!shape.live || shape.regenerate || runner.reason) && <RunBar shape={shape} session={session} runner={runner} />}
    </div>
  );

  return (
    <WorkspaceShell
      slug={detail.tool.slug}
      title={detail.tool.name}
      backHref={ROUTES.PUBLIC.CATEGORY(toolBackPath(detail.tool))}
      toolbar={<ToolbarControls {...props} />}
      input={input}
      output={CustomOutput ? CustomOutput(props) : <ResultPane {...props} />}
      inputLabel={t("studio.input")}
      outputLabel={outputLabelOf(engine, locale, t)}
      status={<StatusContent {...props} />}
      mobilePane={mobilePane}
      onMobilePane={setMobilePane}
      previewMode={props.previewMode}
    />
  );
}
