"use client";

/* Form on the left, result on the right. For calculators, converters, generators and pickers: a few inputs in, a clear answer out. */
import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ToolAssist, hasToolAssist } from "@/components/tools/tool-assist";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ROUTES } from "@/constants/app-routes/routes";
import { toolBackPath } from "@/lib/category-path";
import { outputLabelOf } from "../lib/labels";
import type { LayoutProps } from "../lib/types";
import { PaneFrame } from "../panels/pane-frame";
import { ResultPane } from "../panels/result-pane";
import { RunBar } from "../panels/run-bar";
import { StatusContent } from "../panels/status-content";
import { ToolbarControls } from "../panels/toolbar";
import { WorkspaceShell, type MobilePane } from "../shell/workspace-shell";
import { useMediaQuery, MOBILE_QUERY } from "../hooks/use-media-query";
import { AppButton } from "@/components/custom";

/** Layout with an option form and a result view. */
export function FormResultLayout(props: LayoutProps) {
  const { detail, engine, shape, session, runner, screen, examples, onSample, applyExample } = props;
  const { t, locale } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [mobilePane, setMobilePane] = useState<MobilePane>("input");
  const wasRunning = useRef(false);
  useEffect(() => {
    if (mobile && wasRunning.current && !runner.running && runner.output && !shape.live) setMobilePane("output");
    wasRunning.current = runner.running;
  }, [mobile, runner.running, runner.output, shape.live]);

  const CustomInput = screen?.panels?.input;
  const CustomOutput = screen?.panels?.output;

  const input = (
    <PaneFrame label={t("studio.inputs")} testId="form-pane">
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
          {(examples.length > 0 || onSample) && (
            <div className="flex flex-wrap items-center gap-2" data-testid="examples-row">
              {examples.length > 0 ? (
                <>
                  <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>
                  {examples.map((ex, i) => (
                    <AppButton
                      bare
                      key={ex.label}
                      type="button"
                      onClick={() => applyExample(i)}
                      className="h-7 rounded-full bg-primary/10 px-3 text-xs font-medium text-primary outline-none hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {ex.label}
                    </AppButton>
                  ))}
                </>
              ) : (
                <AppButton
                  bare
                  type="button"
                  onClick={() => onSample?.()}
                  data-testid="workspace-try-example"
                  className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-xs font-medium text-primary outline-none hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("studio.trySample")}
                </AppButton>
              )}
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
      backHref={ROUTES.PUBLIC.CATEGORY(toolBackPath(detail.tool))}
      toolbar={<ToolbarControls {...props} />}
      input={input}
      output={CustomOutput ? CustomOutput(props) : <ResultPane {...props} />}
      inputLabel={t("studio.inputs")}
      outputLabel={outputLabelOf(engine, locale, t)}
      status={<StatusContent {...props} />}
      mobilePane={mobilePane}
      onMobilePane={setMobilePane}
      previewMode={props.previewMode}
    />
  );
}
