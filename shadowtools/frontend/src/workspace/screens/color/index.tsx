"use client";

import { AppButton } from "@/components/custom/app-button";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { COLOR_TOOLS } from "@/tools/client/color";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import type { LayoutProps, ToolScreen } from "../../lib/types";
import { registerCategoryScreen, registerToolScreen } from "../../registry";
import { ColorOutput } from "./output";

function ColorInput({ detail, shape, session, runner, examples, applyExample, onSample, previewMode }: LayoutProps) {
  const { t } = useOptionalI18n();
  const { tool } = detail;
  const { status, statusNote = "" } = COLOR_TOOLS[tool.slug] ?? {};
  const rules = shape.files;
  const fields = shape.layout === "file-batch" ? shape.inlineFields : shape.formFields;

  return (
    <div className="min-w-0 space-y-4">
      {status === "approximate" && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
          {t("colorTools.notices.approximate", { note: statusNote })}
        </p>
      )}
      {status === "experimental" && (
        <p className="rounded-lg border border-info/40 bg-info/10 px-3 py-2 text-xs text-info">
          {t("colorTools.notices.experimental", { note: statusNote })}
        </p>
      )}
      {rules && (
        <>
          <p className="text-xs text-muted-foreground">{t("colorTools.notices.privacy")}</p>
          <FileDropzone
            label={t("studio.files")}
            accept={rules.accept}
            max={rules.max}
            files={session.files}
            onChange={session.setFiles}
            disabled={runner.running}
            maxFileMb={MAX_LOCAL_FILE_MB}
            testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
          />
          {session.files.length === 0 && (examples.length > 0 || onSample) && (
            <div className="flex flex-wrap items-center gap-2" data-testid="examples-row">
              {examples.length > 0 ? (
                <>
                  <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>
                  {examples.map(({ label }, index) => (
                    <AppButton key={index} variant="outline" size="sm" disabled={runner.running} onClick={() => applyExample(index)}>
                      {label}
                    </AppButton>
                  ))}
                </>
              ) : (
                <AppButton variant="outline" size="sm" disabled={runner.running} onClick={() => onSample?.()}>
                  {t("studio.trySample")}
                </AppButton>
              )}
            </div>
          )}
        </>
      )}
      <OptionsForm fields={fields} values={session.values} onChange={session.setValues} disabled={runner.running} hideFieldExamples />
    </div>
  );
}

const FORMATTING_OPTIONS = new Set(["precision", "uppercase", "modernSyntax", "gamut", "whitePoint"]);

const colorScreen: ToolScreen = {
  live: false,
  formFields: "all",
  panels: {
    input: (props) => <ColorInput {...props} />,
    output: (props) => <ColorOutput {...props} />,
  },
};

registerCategoryScreen("color-tools", colorScreen);

for (const slug of CLIENT_CATEGORY_SLUGS["color-tools"]) {
  const spec = COLOR_TOOLS[slug];
  const primaryFields = spec?.options.filter((field) => !FORMATTING_OPTIONS.has(field.name)).map((field) => field.name);
  const screen: ToolScreen = spec?.files
    ? { ...colorScreen, inlineOptions: spec.options.map((field) => field.name) }
    : { ...colorScreen, formFields: primaryFields?.length ? primaryFields : "all" };
  registerToolScreen(slug, screen);
}
