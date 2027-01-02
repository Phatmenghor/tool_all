"use client";

/* Editor on the left, result on the right. For tools that read text and write text: the JSON, developer, text and CSV families. */
import { HeaderSelect } from "@/components/tools/header-presets";
import { useState } from "react";
import { OptionsForm } from "@/components/tools/options-form";
import { ToolAssist, hasToolAssist } from "@/components/tools/tool-assist";
import { useOptionalI18n } from "@/context/i18n-provider";
import { localizeCategoryText } from "@/i18n/category-text";
import { outputLabelOf } from "../lib/labels";
import type { CodeLanguage, LayoutProps } from "../lib/types";
import { InputEditor } from "../panels/input-editor";
import { keepsLayout } from "../lib/auto-format";
import { ResultPane } from "../panels/result-pane";
import { RunBar } from "../panels/run-bar";
import { StatusContent } from "../panels/status-content";
import { ToolbarControls } from "../panels/toolbar";
import { useOptionsColumn } from "../shell/options-column";
import { ResizablePanels } from "../shell/resizable-panels";
import { WorkspaceShell, type MobilePane } from "../shell/workspace-shell";
import { MAX_TEXT } from "../hooks/use-tool-runner";

/** A second box beside a JSON input often takes something else (a schema, XML, a raw request): check it as JSON only when it looks like JSON. */
export function secondBoxLanguage(primary: CodeLanguage, text: string): CodeLanguage {
  return primary === "json" && !/^\s*([[{"]|$)/.test(text) ? "text" : primary;
}

/** A JSON box that also accepts a route list ("GET /users"), a commented file or a .proto schema: those are not checked as JSON. */
export function firstBoxLanguage(language: CodeLanguage, text: string): CodeLanguage {
  const other = /^\s*((GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+[/h]|#|\/\/|syntax\s*=)/i;
  return language === "json" && other.test(text) ? "text" : language;
}

/** Layout with a text editor on the left and the result on the right. */
export function EditorOutputLayout(props: LayoutProps) {
  const { detail, engine, shape, session, runner, screen, onSample } = props;
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const ws = detail.definition.workspace;
  const dbLabel = (kh && ws?.inputLabelKh?.trim() ? ws.inputLabelKh : ws?.inputLabelEn?.trim()) || null;
  const dbPlaceholder = (kh && ws?.inputPlaceholderKh?.trim() ? ws.inputPlaceholderKh : ws?.inputPlaceholderEn?.trim()) || null;

  const [mobilePane, setMobilePane] = useState<MobilePane>("input");
  const options = useOptionsColumn(props);
  const [inputSplit, setInputSplit] = useState(50);

  const inputLabel = (i: number) => {
    const spec = shape.inputs[i];
    if (!spec) return t("studio.input");
    if (spec.kind === "field")
      return (kh && spec.field.labelKh?.trim() ? spec.field.labelKh : localizeCategoryText(t, spec.field.label)) || t("studio.input");
    const label = dbLabel ?? engine.inputLabel;
    return label && label.length <= 36 ? localizeCategoryText(t, label) : t("studio.input");
  };

  const languageOf = (spec: (typeof shape.inputs)[number], i: number) => {
    const own = spec.kind === "field" ? screen?.fieldLanguages?.[spec.field.name] : undefined;
    if (own) return own;
    const text = session.inputText(spec.id);
    return i > 0 ? secondBoxLanguage(shape.inputLanguage, text) : firstBoxLanguage(shape.inputLanguage, text);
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

  const editor = (spec: (typeof shape.inputs)[number], i: number) => (
    <InputEditor
      key={spec.id}
      id={spec.id.replace(/[^a-z0-9-]/gi, "-")}
      label={inputLabel(i)}
      value={session.inputText(spec.id)}
      onChange={(v) => session.setInputText(spec.id, v)}
      language={languageOf(spec, i)}
      autoFormat={!keepsLayout(detail.tool.slug)}
      placeholder={
        spec.kind === "field"
          ? kh && spec.field.placeholderKh?.trim()
            ? spec.field.placeholderKh
            : spec.field.placeholder
          : dbPlaceholder ||
            (dbLabel && dbLabel.length > 36 ? dbLabel : undefined) ||
            engine.inputPlaceholder ||
            t("workspace.inputPlaceholder")
      }
      onSample={i === 0 ? (onSample ?? undefined) : undefined}
      maxChars={MAX_TEXT}
      disabled={runner.running && !shape.live}
    />
  );

  const headers = shape.inputs.find((i) => i.kind === "field" && i.field.name === "headers");

  const input = (
    <div className="flex h-full min-h-0 flex-col">
      {screen?.panels?.inputNotice?.(props)}
      {assist}
      {/* Without the options column (narrow screens) the header list sits above the boxes. */}
      {!options && headers && (
        <div className="shrink-0 border-b border-border/60 p-3">
          <HeaderSelect
            value={session.inputText(headers.id)}
            onChange={(v) => session.setInputText(headers.id, v)}
            disabled={runner.running && !shape.live}
          />
        </div>
      )}
      {/* One scroll area: on a short screen many fields must not squeeze the input out from under the Run bar. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {!options && shape.inlineFields.length > 0 && (
          <div className="shrink-0 border-b border-border/60 p-3 [container-type:inline-size]" data-testid="inline-fields">
            <OptionsForm
              fields={shape.inlineFields}
              values={session.values}
              onChange={session.setValues}
              disabled={runner.running && !shape.live}
              hideFieldExamples
            />
          </div>
        )}
        <div className="flex min-h-[10rem] flex-1 flex-col divide-y divide-border/60 overflow-y-auto">
          {CustomInput ? (
            CustomInput(props)
          ) : shape.inputs.length === 2 ? (
            // Two boxes: the divider between them sets how tall each one is.
            <ResizablePanels
              stacked
              split={inputSplit}
              onSplit={setInputSplit}
              label={t("studio.resize")}
              className="min-h-[22rem]"
              first={<div className="h-full">{editor(shape.inputs[0], 0)}</div>}
              second={<div className="h-full">{editor(shape.inputs[1], 1)}</div>}
            />
          ) : (
            shape.inputs.map((spec, i) => (
              <div key={spec.id} className={shape.inputs.length > 1 ? "min-h-[11rem] flex-1" : "min-h-[7rem] flex-1"}>
                {editor(spec, i)}
              </div>
            ))
          )}
        </div>
      </div>
      {(!shape.live || shape.regenerate || runner.reason) && <RunBar shape={shape} session={session} runner={runner} />}
    </div>
  );

  return (
    <WorkspaceShell
      slug={detail.tool.slug}
      title={detail.tool.name}
      toolbar={<ToolbarControls {...props} optionsBeside={Boolean(options)} />}
      options={options}
      input={input}
      output={CustomOutput ? CustomOutput(props) : <ResultPane {...props} />}
      inputLabel={t("studio.input")}
      outputLabel={outputLabelOf(engine, locale, t)}
      status={<StatusContent {...props} />}
      completedResult={!runner.running && !runner.stale && (!shape.live || shape.regenerate) ? (runner.output ?? runner.error) : null}
      mobilePane={mobilePane}
      onMobilePane={setMobilePane}
      previewMode={props.previewMode}
    />
  );
}
