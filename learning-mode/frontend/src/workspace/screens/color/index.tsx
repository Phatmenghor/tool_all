"use client";

import { AppButton } from "@/components/custom/app-button";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { COLOR_TOOLS } from "@/tools/client/color";
import { CVD_SOURCES } from "@/tools/client/color/core/metrics";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import type { LayoutProps, ToolScreen } from "../../lib/types";
import { registerCategoryScreen, registerToolScreen } from "../../registry";
import { ColorOutput } from "./output";

const KHMER_STATUS_NOTES: Record<string, string> = {
  [`${CVD_SOURCES.machado}. Simulation only, not a diagnosis.`]:
    "ប្រើម៉ាទ្រីសរបស់ Machado, Oliveira និង Fernandes (2009) នៅកម្រិត 1.0។ កម្រិតមធ្យមត្រូវបានប៉ាន់ស្មានដោយលាយជាលីនេអ៊ែរជាមួយម៉ាទ្រីសឯកតា។ នេះគ្រាន់តែជាការក្លែងធ្វើ មិនមែនជាការធ្វើរោគវិនិច្ឆ័យទេ។",
  "Tanner Helland curve fit of the Planckian locus": "ប្រើខ្សែកោងប្រហាក់ប្រហែលរបស់ Tanner Helland សម្រាប់ខ្សែកោង Planckian។",
  "stacked radial gradients imitate a mesh": "ដាក់ជម្រាលពណ៌រាងរង្វង់ត្រួតគ្នា ដើម្បីបង្កើតលំនាំស្រដៀងនឹងសំណាញ់។",
  "Scale computed in OKLCH; vendor palettes are hand-tuned": "គណនាកម្រិតពណ៌ក្នុង OKLCH។ ក្រុមហ៊ុនកែសម្រួលក្ដារពណ៌របស់ខ្លួនដោយដៃ។",
  "OKLCH lightness curve calibrated to Tailwind 50-950 steps": "កែតម្រូវខ្សែកោងភាពភ្លឺក្នុង OKLCH ឱ្យស្របនឹងកម្រិត 50–950 របស់ Tailwind។",
  "RGB channel scaling from black-body curve fit": "កែតម្រូវឆានែល RGB តាមខ្សែកោងប្រហាក់ប្រហែលនៃវិទ្យុសកម្មវត្ថុខ្មៅ។",
  "8-bit sRGB PNG output without ICC profile embedding": "បង្កើតរូបភាព PNG ជា sRGB 8 ប៊ីត ដោយមិនបង្កប់ប្រវត្តិរូបពណ៌ ICC។",
};

const PIXEL_DIMENSION_TOOLS = new Set([
  "gradient-to-image-converter",
  "gradient-to-svg-converter",
  "svg-gradient-generator",
  "svg-color-generator",
]);
const CSS_WIDTH_TOOLS = new Set(["css-border-color-generator", "css-outline-color-generator"]);

function ColorInput({ detail, shape, session, runner, examples, applyExample, onSample, previewMode }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const { tool } = detail;
  const { status, statusNote = "" } = COLOR_TOOLS[tool.slug] ?? {};
  const note = locale === "kh" ? (KHMER_STATUS_NOTES[statusNote] ?? statusNote) : statusNote;
  const rules = shape.files;
  const fields = (shape.layout === "file-batch" ? shape.inlineFields : shape.formFields).map((field) => {
    if (field.name === "width" && (PIXEL_DIMENSION_TOOLS.has(tool.slug) || CSS_WIDTH_TOOLS.has(tool.slug))) {
      return { ...field, label: "Width (px)", labelKh: "ទទឹង (px)" };
    }
    if (tool.slug === "css-outline-color-generator" && field.name === "offset") {
      return { ...field, label: "Offset (px)", labelKh: "គម្លាត (px)" };
    }
    if (PIXEL_DIMENSION_TOOLS.has(tool.slug) && field.name === "height") {
      return { ...field, label: "Height (px)", labelKh: "កម្ពស់ (px)" };
    }
    if (tool.slug === "css-color-function-converter" && field.name === "targetFunction") {
      return { ...field, label: "Target function", labelKh: "អនុគមន៍ពណ៌គោលដៅ" };
    }
    return field;
  });

  return (
    <div className="min-w-0 space-y-4">
      {status === "approximate" && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
          {t("colorTools.notices.approximate", { note })}
        </p>
      )}
      {status === "experimental" && (
        <p className="rounded-lg border border-info/40 bg-info/10 px-3 py-2 text-xs text-info">
          {t("colorTools.notices.experimental", { note })}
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
