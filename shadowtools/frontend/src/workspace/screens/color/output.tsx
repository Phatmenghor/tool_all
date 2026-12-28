"use client";

import { AppButton } from "@/components/custom/app-button";
import { copyText } from "@/components/shared/common/copy-text";
import { KeyValueReport } from "@/components/tools/key-value-report";
import { useOptionalI18n } from "@/context/i18n-provider";
import { CVD_SOURCES } from "@/tools/client/color/core/metrics";
import type { SwatchItem } from "@/tools/client/color/core/spec";
import { useState } from "react";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

const SWATCHES_PER_PAGE = 36;
const HEX_SWATCH = /^#(?:[\da-f]{6}|[\da-f]{8})$/i;
const KHMER_REPORT_LABELS: Record<string, string> = {
  targetFunction: "អនុគមន៍ពណ៌គោលដៅ",
  dominant: "ពណ៌លេចធ្លោ",
  dominantColor: "ពណ៌លេចធ្លោ",
  title: "ចំណងជើង",
  summary: "សង្ខេប",
  standard: "ស្តង់ដារ",
  entries: "ធាតុយោង",
  spec: "លក្ខណៈបច្ចេកទេស",
};
const GENERATED_ROLE_TOOLS = new Set([
  "accessible-color-generator",
  "accessible-color-palette-generator",
  "alpha-compositing-calculator",
  "color-contrast-fixer",
  "disabled-color-generator",
  "focus-color-generator",
  "hex-color-picker",
  "hsl-color-picker",
  "hsla-color-picker",
  "hover-color-generator",
  "hsv-color-picker",
  "image-color-picker",
  "opposite-color-finder",
  "text-and-background-contrast-checker",
  "wcag-aa-contrast-checker",
  "website-color-palette-generator",
]);
const KHMER_SWATCH_ROLES: Record<string, string> = {
  bg: "ផ្ទៃខាងក្រោយ",
  background: "ផ្ទៃខាងក្រោយ",
  foreground: "ផ្ទៃខាងមុខ",
  "old fg": "ផ្ទៃខាងមុខដើម",
  "old bg": "ផ្ទៃខាងក្រោយដើម",
  "new fg": "ផ្ទៃខាងមុខថ្មី",
  "new bg": "ផ្ទៃខាងក្រោយថ្មី",
  primary: "ពណ៌ចម្បង",
  secondary: "ពណ៌បន្ទាប់បន្សំ",
  accent: "ពណ៌រំលេច",
  success: "ជោគជ័យ",
  warning: "ការព្រមាន",
  danger: "គ្រោះថ្នាក់",
  surface: "ផ្ទៃ",
  border: "ស៊ុម",
  text: "អក្សរ",
  "text-muted": "អក្សរពណ៌ស្រាល",
  result: "លទ្ធផល",
  color: "ពណ៌",
  default: "លំនាំដើម",
  hover: "ពេលដាក់ព្រួញលើ",
  active: "សកម្ម",
  disabled: "បានបិទ",
  focusRing: "ស៊ុមបង្ហាញការផ្ដោត",
  "RGB inverse": "ពណ៌បញ្ច្រាស RGB",
  "OKLab opposite": "ពណ៌ផ្ទុយ OKLab",
  "hue opposite": "លាំពណ៌ផ្ទុយ",
};
const KHMER_REPORT_NOTES: Record<string, string> = {
  [CVD_SOURCES.machado]:
    "ម៉ាទ្រីសកម្រិត 1.0 របស់ Machado, Oliveira និង Fernandes (2009)។ កម្រិតមធ្យមត្រូវបានប៉ាន់ស្មានដោយលាយជាលីនេអ៊ែរជាមួយម៉ាទ្រីសឯកតា។",
  "Simulation only, not a medical diagnosis.": "នេះគ្រាន់តែជាការក្លែងធ្វើ មិនមែនជាការធ្វើរោគវិនិច្ឆ័យទេ។",
  "Simulation only, not a medical diagnosis. Individual colour vision varies.":
    "នេះគ្រាន់តែជាការក្លែងធ្វើ មិនមែនជាការធ្វើរោគវិនិច្ឆ័យទេ។ ការមើលឃើញពណ៌ខុសគ្នាតាមមនុស្សម្នាក់ៗ។",
  "Uses Rec. 709 luma weights; also see Image Tools for full photo editing.":
    "ប្រើមេគុណពន្លឺ Rec. 709។ សម្រាប់ការកែរូបថតពេញលេញ សូមមើលឧបករណ៍រូបភាព។",
  "WCAG 2.x relative luminance: L = 0.2126*R + 0.7152*G + 0.0722*B on linearized sRGB":
    "ពន្លឺធៀបតាម WCAG 2.x ក្នុង sRGB លីនេអ៊ែរ៖ L = 0.2126*R + 0.7152*G + 0.0722*B",
  "Perceptually oriented lightness (L*) and opponent axes (a* green-red, b* blue-yellow) with D50 and D65 white points.":
    "ភាពភ្លឺ (L*) និងអ័ក្សពណ៌ផ្ទុយ (a* បៃតង–ក្រហម និង b* ខៀវ–លឿង) ផ្អែកលើការមើលឃើញ ដោយមានចំណុចស D50 និង D65។",
  "Polar form of CIE Lab: Lightness (L), Chroma (C), and Hue angle (H).":
    "ទម្រង់ប៉ូលនៃ CIE Lab៖ ភាពភ្លឺ (L) កម្រិតពណ៌ (C) និងមុំលាំពណ៌ (H)។",
  "Modern perceptual colour space designed by Björn Ottosson (2020) for smooth gradients and gamut mapping.":
    "លំហពណ៌ផ្អែកលើការមើលឃើញ ដែល Björn Ottosson រចនានៅឆ្នាំ 2020 សម្រាប់ការផ្លាស់ពណ៌រលូន និងការផ្គូផ្គងជួរពណ៌។",
  "Polar form of OKLab: ideal for accessible design systems, predictable lightness ramps, and CSS Color 4 gamut mapping.":
    "ទម្រង់ប៉ូលនៃ OKLab សម្រាប់ប្រព័ន្ធរចនាដែលងាយប្រើ លំដាប់ភាពភ្លឺដែលអាចព្យាករបាន និងការផ្គូផ្គងជួរពណ៌តាម CSS Color 4។",
  "Guidelines for elevation, desaturated dark-mode accents, surface contrast, and avoiding pure #000000 halation.":
    "គោលការណ៍សម្រាប់កម្ពស់ផ្ទៃ ពណ៌រំលេចស្រាលក្នុងរបៀបងងឹត កម្រិតពណ៌ផ្ទុយរវាងផ្ទៃ និងការជៀសវាងពន្លឺសាយនៅជុំវិញពណ៌ខ្មៅសុទ្ធ #000000។",
  "Legacy comma-separated rgb()/rgba() vs CSS Color 4 space-separated syntax with slash alpha.":
    "ទម្រង់ចាស់ rgb()/rgba() ប្រើសញ្ញាក្បៀស។ ទម្រង់ CSS Color 4 ប្រើចន្លោះ និងសញ្ញា / សម្រាប់អាល់ហ្វា។",
  "Tanner Helland black-body curve fit (approximate, 1000-40000 K)":
    "ខ្សែកោងវិទ្យុសកម្មវត្ថុខ្មៅរបស់ Tanner Helland (ប្រហាក់ប្រហែល ចន្លោះ 1000–40000 K)។",
  "Browsers decode images into sRGB canvas pixel buffers; full ICC profile parsing is limited to PNG metadata chunks.":
    "កម្មវិធីរុករកបម្លែងរូបភាពទៅជាភីកសែល sRGB ក្នុង canvas។ ការអានប្រវត្តិរូបពណ៌ ICC មានកម្រិតត្រឹមផ្នែកទិន្នន័យមេតារបស់ PNG។",
  "Canvas output is 8-bit sRGB PNG; wide-gamut ICC tagging is not supported in-browser.":
    "លទ្ធផលពី canvas ជា PNG ក្នុង sRGB 8 ប៊ីត។ កម្មវិធីរុករកមិនគាំទ្រការបន្ថែមស្លាក ICC សម្រាប់ជួរពណ៌ទូលាយទេ។",
  "The same seed, style and count always give the same colours.": "លេខគ្រាប់ពូជ រចនាប័ទ្ម និងចំនួនដូចគ្នា តែងផ្ដល់ពណ៌ដូចគ្នា។",
  "mulberry32 seeded from the UTF-16 text of the seed": "mulberry32 ចាប់ផ្ដើមពីអត្ថបទ UTF-16 នៃគ្រាប់ពូជ។",
  "not perceptible by the human eye": "ភ្នែកមនុស្សមើលមិនឃើញភាពខុសគ្នា។",
  "perceptible only by close observation": "ឃើញភាពខុសគ្នាតែពេលពិនិត្យមើលយ៉ាងម៉ត់ចត់។",
  "perceptible at a glance": "ឃើញភាពខុសគ្នាភ្លាមៗ។",
  "colours are more similar than opposite": "ពណ៌ទាំងពីរមានភាពស្រដៀងគ្នាច្រើនជាងភាពផ្ទុយគ្នា។",
  "colours are clearly different": "ពណ៌ទាំងពីរខុសគ្នាយ៉ាងច្បាស់។",
  "RGB inverse flips each channel; OKLab opposite flips lightness and both colour axes; hue opposite only rotates the hue by 180 degrees.":
    "ពណ៌បញ្ច្រាស RGB បញ្ច្រាសឆានែលនីមួយៗ។ ពណ៌ផ្ទុយ OKLab បញ្ច្រាសភាពភ្លឺ និងអ័ក្សពណ៌ទាំងពីរ។ ពណ៌ផ្ទុយតាមលាំពណ៌បង្វិលលាំពណ៌ត្រឹម 180 ដឺក្រេ។",
};
const REPORT_NOTE_FIELDS = new Set(["matrixSource", "disclaimer", "model", "note", "algorithm", "meaning", "summary", "spec"]);

function isSwatchList(value: unknown): value is SwatchItem[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => item && typeof item.hex === "string" && HEX_SWATCH.test(item.hex))
  );
}

function SwatchBar({ items }: { items: SwatchItem[] }) {
  const { t, locale } = useOptionalI18n();
  const [requestedPage, setPage] = useState(0);
  const lastPage = Math.ceil(items.length / SWATCHES_PER_PAGE) - 1;
  const page = Math.min(requestedPage, lastPage);
  const start = page * SWATCHES_PER_PAGE;
  const end = Math.min(start + SWATCHES_PER_PAGE, items.length);
  const number = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en");

  return (
    <section className="min-w-0 space-y-2" aria-label={t("colorTools.views.swatches")}>
      <h3 className="text-xs font-medium text-muted-foreground">{t("colorTools.views.swatches")}</h3>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2">
        {items.slice(start, end).map(({ hex, label }, index) => (
          <li key={start + index} className="min-w-0">
            <AppButton
              bare
              onClick={() => void copyText(hex, { announce: true })}
              aria-label={`${t("colorTools.actions.copy")} ${hex}${label ? ` (${label})` : ""}`}
              className="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card text-left hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="block h-16 w-full" style={{ backgroundColor: hex }} aria-hidden="true" />
              <span className="w-full space-y-1 px-2 py-1.5 text-xs [overflow-wrap:anywhere]">
                <span className="block font-mono font-medium text-foreground">{hex}</span>
                {label && <span className="block text-muted-foreground">{label}</span>}
              </span>
            </AppButton>
          </li>
        ))}
      </ul>
      {lastPage > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs tabular-nums text-muted-foreground" role="status">
            {t("table.showing", { from: number.format(start + 1), to: number.format(end), total: number.format(items.length) })}
          </p>
          <div className="flex flex-wrap gap-2">
            <AppButton variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
              {t("common.previous")}
            </AppButton>
            <AppButton variant="outline" size="sm" disabled={page === lastPage} onClick={() => setPage(page + 1)}>
              {t("common.next")}
            </AppButton>
          </div>
        </div>
      )}
    </section>
  );
}

export function ColorOutput(props: LayoutProps) {
  const { t, locale } = useOptionalI18n();

  return (
    <ResultPane
      {...props}
      renderReport={({ swatches, previewCss, ...rest }) => {
        const labels = locale === "kh" && GENERATED_ROLE_TOOLS.has(props.detail.tool.slug) ? KHMER_SWATCH_ROLES : null;
        const items = !isSwatchList(swatches)
          ? null
          : labels
            ? swatches.map(({ hex, label }) => ({ hex, label: label && (labels[label] ?? label) }))
            : swatches;
        const gradient = typeof previewCss === "string" && previewCss.trim() ? previewCss : null;
        const baseColor = rest.baseColor;
        const gradientBase = typeof baseColor === "string" && HEX_SWATCH.test(baseColor) ? baseColor : undefined;
        const imageFile = props.runner.output?.file?.mime.startsWith("image/");
        const report = Object.fromEntries(
          Object.entries(rest).map(([key, value]) => {
            if (imageFile && key === "width") return [locale === "kh" ? "ទទឹង (px)" : "width (px)", value];
            if (imageFile && key === "height") return [locale === "kh" ? "កម្ពស់ (px)" : "height (px)", value];
            if (imageFile && key === "localProcessing") {
              return [locale === "kh" ? "ដំណើរការក្នុងឧបករណ៍" : "local processing", t("colorTools.notices.privacy")];
            }
            if (locale !== "kh") return [key, value];
            if (key === "state" && typeof value === "string" && labels) return [key, labels[value] ?? value];
            const text = typeof value === "string" && REPORT_NOTE_FIELDS.has(key) ? KHMER_REPORT_NOTES[value] ?? value : value;
            return [KHMER_REPORT_LABELS[key] ?? key, text];
          }),
        );

        return (
          <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]" data-testid="color-report">
            {gradient && (
              <section className="space-y-2">
                <h3 className="text-xs font-medium text-muted-foreground">{t("colorTools.views.preview")}</h3>
                <div
                  className="h-28 w-full rounded-lg border border-border shadow-inner"
                  style={{ backgroundColor: gradientBase, backgroundImage: gradient }}
                  role="img"
                  aria-label={t("colorTools.views.preview")}
                />
              </section>
            )}
            {items && <SwatchBar items={items} />}
            <KeyValueReport data={report} />
          </div>
        );
      }}
    />
  );
}
