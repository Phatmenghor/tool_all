"use client";

/* Form on the left, result on the right. For calculators, converters, generators and pickers: a few inputs in, a clear answer out. */
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { ToolAssist, hasToolAssist } from "@/components/tools/tool-assist";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { outputLabelOf } from "../lib/labels";
import type { LayoutProps } from "../lib/types";
import { PaneButton, PaneFrame } from "../panels/pane-frame";
import { ResultPane } from "../panels/result-pane";
import { RunBar } from "../panels/run-bar";
import { StatusContent } from "../panels/status-content";
import { ToolbarControls } from "../panels/toolbar";
import { WorkspaceShell, type MobilePane } from "../shell/workspace-shell";
import { MOBILE_QUERY, useMediaQuery } from "../hooks/use-media-query";
import type { OptionField } from "@/features/categories";
import type { ToolShape } from "../lib/types";
import { AppButton } from "@/components/custom";

/** On a phone the form pane is short: more fields than this would sit below the fold with no hint, so the rest go to the Options sheet. */
export const PHONE_INLINE_FIELDS = 3;

/** Phone only: keep the first few fields (required ones first) in the form and move the others behind the Options button. */
export function phoneShape(shape: ToolShape, customForm: boolean): ToolShape {
  if (customForm || shape.formFields.length <= PHONE_INLINE_FIELDS + 1) return shape;
  const rank = (f: OptionField) => (f.required ? 0 : 1);
  const keep = new Set(
    [...shape.formFields]
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, PHONE_INLINE_FIELDS)
      .map((f) => f.name),
  );
  const moved = shape.formFields.filter((f) => !keep.has(f.name));
  return {
    ...shape,
    formFields: shape.formFields.filter((f) => keep.has(f.name)),
    optionFields: [...moved, ...shape.optionFields],
    basicNames: [...moved.map((f) => f.name), ...shape.basicNames],
  };
}

/** Layout with an option form and a result view. */
export function FormResultLayout(rawProps: LayoutProps) {
  const phone = useMediaQuery(MOBILE_QUERY);
  const customForm = Boolean(rawProps.screen?.panels?.input || rawProps.screen?.formFields);
  const props = phone ? { ...rawProps, shape: phoneShape(rawProps.shape, customForm) } : rawProps;
  const { detail, engine, shape, session, runner, screen, examples, onSample, applyExample } = props;
  const { t, locale } = useOptionalI18n();
  const [mobilePane, setMobilePane] = useState<MobilePane>("input");

  const CustomInput = screen?.panels?.input;
  const CustomOutput = screen?.panels?.output;

  const input = (
    <PaneFrame
      label={t("studio.inputs")}
      testId="form-pane"
      actions={
        examples.length === 0 &&
        onSample && (
          <PaneButton icon={<Sparkles />} onClick={() => onSample()} testId="workspace-try-example">
            {t("studio.trySample")}
          </PaneButton>
        )
      }
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 [container-type:inline-size] sm:p-4">
          {examples.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" data-testid="examples-row">
              <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>
              {examples.map((ex, i) => (
                <AppButton
                  bare
                  key={ex.label}
                  type="button"
                  onClick={() => applyExample(i)}
                  className="min-h-[var(--control-sm)] rounded-full bg-primary/10 px-3 text-xs font-medium text-primary outline-none hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {ex.label}
                </AppButton>
              ))}
            </div>
          )}
          {hasToolAssist(detail.tool.slug) && (
            <ToolAssist
              slug={detail.tool.slug}
              fieldNames={(detail.definition.options ?? []).map((f) => f.name)}
              files={session.files}
              values={session.values}
              onChange={session.setValues}
              disabled={runner.running}
            />
          )}
          {CustomInput ? (
            CustomInput(props)
          ) : (
            <OptionsForm
              fields={shape.formFields}
              values={session.values}
              onChange={session.setValues}
              disabled={runner.running && !shape.live}
              hideFieldExamples
            />
          )}
        </div>
        {(!shape.live || shape.regenerate || runner.reason) && <RunBar shape={shape} session={session} runner={runner} />}
      </div>
    </PaneFrame>
  );

  return (
    <WorkspaceShell
      slug={detail.tool.slug}
      title={detail.tool.name}
      compact
      toolbar={<ToolbarControls {...props} />}
      input={input}
      output={CustomOutput ? CustomOutput(props) : <ResultPane {...props} />}
      inputLabel={t("studio.inputs")}
      outputLabel={outputLabelOf(engine, locale, t)}
      status={<StatusContent {...props} />}
      completedResult={!runner.running && !runner.stale && (!shape.live || shape.regenerate) ? (runner.output ?? runner.error) : null}
      mobilePane={mobilePane}
      onMobilePane={setMobilePane}
      previewMode={props.previewMode}
    />
  );
}
