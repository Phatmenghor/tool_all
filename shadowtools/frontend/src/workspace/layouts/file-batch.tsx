"use client";

/* Drop files on the left, results on the right. For PDF, image, office, archive, audio and video tools. */
import { OptionsForm } from "@/components/tools/options-form";
import { useEffect, useRef, useState } from "react";
import { ToolAssist, hasToolAssist } from "@/components/tools/tool-assist";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { ROUTES } from "@/constants/app-routes/routes";
import { toolBackPath } from "@/lib/category-path";
import { outputLabelOf } from "../lib/labels";
import type { LayoutProps } from "../lib/types";
import { BatchResults } from "../panels/batch-results";
import { PaneFrame } from "../panels/pane-frame";
import { ResultPane } from "../panels/result-pane";
import { RunBar } from "../panels/run-bar";
import { StatusContent } from "../panels/status-content";
import { ToolbarControls } from "../panels/toolbar";
import { WorkspaceShell, type MobilePane } from "../shell/workspace-shell";
import { useMediaQuery, MOBILE_QUERY } from "../hooks/use-media-query";

/** Local files are read in the tab; this cap keeps very large files from freezing it. */
export const MAX_LOCAL_FILE_MB = 200;

/** Layout for tools that take files and return files. */
export function FileBatchLayout(props: LayoutProps) {
  const { detail, engine, shape, session, runner, screen, previewMode } = props;
  const { t, locale } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [mobilePane, setMobilePane] = useState<MobilePane>("input");
  const wasRunning = useRef(false);
  useEffect(() => {
    if (mobile && wasRunning.current && !runner.running && runner.output) setMobilePane("output");
    wasRunning.current = runner.running;
  }, [mobile, runner.running, runner.output]);

  const rules = shape.files!;
  const { tool, definition } = detail;
  const out = runner.output;
  const useBatch = Boolean(out && ((out.items && out.items.length > 0) || out.file));
  const CustomInput = screen?.panels?.input;
  const CustomOutput = screen?.panels?.output;

  const downloadAll = () => {
    if (!out?.file) return;
    const blob = out.file.content instanceof Blob ? out.file.content : new Blob([out.file.content], { type: out.file.mime });
    try {
      saveBlobAs(blob, out.file.name);
    } catch {
      /* empty blob */
    }
  };

  const input = (
    <PaneFrame label={t("studio.files")} testId="file-pane">
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
          {CustomInput ? (
            CustomInput(props)
          ) : (
            <>
              <FileDropzone
                label={rules.label || t("workspace.selectLocalFile", { accept: rules.accept.join(", ") })}
                accept={rules.accept}
                max={rules.max}
                files={session.files}
                onChange={session.setFiles}
                disabled={runner.running}
                maxFileMb={MAX_LOCAL_FILE_MB}
                testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
              />
              {hasToolAssist(tool.slug) && (
                <ToolAssist
                  slug={tool.slug}
                  fieldNames={(definition.options ?? []).map((f) => f.name)}
                  files={session.files}
                  values={session.values}
                  onChange={session.setValues}
                  disabled={runner.running}
                />
              )}
              {/* Required options stay visible so a file tool is never blocked by something hidden in a popover. */}
              {shape.inlineFields.length > 0 && (
                <OptionsForm
                  fields={shape.inlineFields}
                  values={session.values}
                  onChange={session.setValues}
                  disabled={runner.running}
                  hideFieldExamples
                />
              )}
            </>
          )}
        </div>
        <RunBar shape={shape} session={session} runner={runner} />
      </div>
    </PaneFrame>
  );

  const output = CustomOutput ? (
    CustomOutput(props)
  ) : useBatch && out ? (
    <PaneFrame label={outputLabelOf(engine, locale, t)} testId="result-pane">
      <BatchResults output={out} fallbackName={tool.slug} onDownloadAll={out.file ? downloadAll : undefined} />
    </PaneFrame>
  ) : (
    <ResultPane {...props} />
  );

  return (
    <WorkspaceShell
      slug={tool.slug}
      title={tool.name}
      backHref={ROUTES.PUBLIC.CATEGORY(toolBackPath(tool))}
      toolbar={<ToolbarControls {...props} />}
      input={input}
      output={output}
      inputLabel={t("studio.files")}
      outputLabel={outputLabelOf(engine, locale, t)}
      status={<StatusContent {...props} />}
      mobilePane={mobilePane}
      onMobilePane={setMobilePane}
      previewMode={previewMode}
    />
  );
}
