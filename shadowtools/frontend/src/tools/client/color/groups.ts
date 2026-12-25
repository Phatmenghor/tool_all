/* Group metadata for all 13 Color Tools groups (EN + KH) and manifest slug-to-group lookup. */
/* Slug, name and group of every tool. Mirrors docs/color-tools-manifest.json; the test in __tests__/tools.test.ts fails if they drift. */
import toolsIndex from "./tools-index.json";

export interface ColorGroupMeta {
  slug: string;
  dbSlug: string;
  code: string;
  name: string;
  nameKh: string;
  descEn: string;
  descKh: string;
}

export const dbGroupSlug = (slug: string): string => (slug === "learning-and-references" ? "color-learning-and-references" : slug);

export const COLOR_GROUPS: readonly ColorGroupMeta[] = [
  {
    slug: "color-pickers-and-generators",
    dbSlug: "color-pickers-and-generators",
    code: "cat_color_pick",
    name: "Color Pickers & Generators",
    nameKh: "ឧបករណ៍ជ្រើសរើស និងបង្កើតពណ៌",
    descEn: "Pick, inspect and generate colours across HEX, RGB, HSL, HSV, CMYK and OKLCH with deterministic seeds and gamut checks.",
    descKh: "ជ្រើសរើស ពិនិត្យ និងបង្កើតពណ៌ក្នុងទម្រង់ HEX, RGB, HSL, HSV, CMYK និង OKLCH ជាមួយការត្រួតពិនិត្យដែនពណ៌។",
  },
  {
    slug: "color-converters",
    dbSlug: "color-converters",
    code: "cat_color_conv",
    name: "Color Converters",
    nameKh: "ឧបករណ៍បម្លែងពណ៌",
    descEn:
      "Convert colours accurately between HEX, RGB, HSL, HSV, HWB, CMYK, CIE Lab/LCH, OKLab/OKLCH, XYZ, YUV, YCbCr and wide-gamut RGB spaces.",
    descKh: "បម្លែងពណ៌យ៉ាងត្រឹមត្រូវរវាង HEX, RGB, HSL, HSV, HWB, CMYK, CIE Lab/LCH, OKLab/OKLCH, XYZ, YUV, YCbCr និងលំហពណ៌ទូលាយ។",
  },
  {
    slug: "color-palette-tools",
    dbSlug: "color-palette-tools",
    code: "cat_color_pal",
    name: "Color Palette Tools",
    nameKh: "ឧបករណ៍ក្ដារលាយពណ៌",
    descEn: "Generate, harmonize, expand, sort, deduplicate, extract and convert colour palettes for branding, UI and illustration.",
    descKh: "បង្កើត ផ្គូផ្គង តម្រៀប លុបពណ៌ស្ទួន ទាញយក និងបម្លែងក្ដារលាយពណ៌សម្រាប់ម៉ាកយីហោ និងការរចនាចំណុចប្រទាក់។",
  },
  {
    slug: "gradient-tools",
    dbSlug: "gradient-tools",
    code: "cat_color_grad",
    name: "Gradient Tools",
    nameKh: "ឧបករណ៍ពណ៌ជម្រាល",
    descEn: "Build, edit, reverse, interpolate and export linear, radial, conic, repeating, mesh, animated, SVG and PNG gradients.",
    descKh: "បង្កើត កែសម្រួល បញ្ច្រាស និងនាំចេញពណ៌ជម្រាលប្រភេទលីនេអ៊ែរ រ៉ាដ្យាល់ កូនិក SVG និង PNG។",
  },
  {
    slug: "color-mixing-and-adjustment",
    dbSlug: "color-mixing-and-adjustment",
    code: "cat_color_mix",
    name: "Color Mixing & Adjustment",
    nameKh: "ឧបករណ៍លាយ និងកែសម្រួលពណ៌",
    descEn:
      "Mix, blend, tint, shade, tone, invert and adjust brightness, contrast, saturation, hue, lightness, opacity and alpha compositing.",
    descKh: "លាយ កែសម្រួលពន្លឺ កម្រិតពណ៌ ភាពឆ្អែត តម្លាភាព និងការផ្សំអាល់ហ្វារបស់ពណ៌។",
  },
  {
    slug: "color-accessibility-tools",
    dbSlug: "color-accessibility-tools",
    code: "cat_color_a11y",
    name: "Color Accessibility Tools",
    nameKh: "ឧបករណ៍លទ្ធភាពប្រើប្រាស់ពណ៌",
    descEn:
      "Check WCAG 2.x AA/AAA and experimental APCA contrast, fix failing pairs, simulate colour vision deficiency and build accessible palettes.",
    descKh: "ពិនិត្យកម្រិតផ្ទុយពណ៌ WCAG 2.x AA/AAA និង APCA កែសម្រួលគូពណ៌ និងក្លែងធ្វើភាពខ្វះការមើលឃើញពណ៌។",
  },
  {
    slug: "image-color-tools",
    dbSlug: "image-color-tools",
    code: "cat_color_img",
    name: "Image Color Tools",
    nameKh: "ឧបករណ៍ពណ៌រូបភាព",
    descEn:
      "Pick pixels, extract dominant palettes, inspect histograms and transparency, and apply local-only colour transforms in your browser.",
    descKh: "ចាប់ពណ៌ភីកសែល ទាញយកក្ដារលាយពណ៌ វិភាគហ៊ីស្តូក្រាម និងកែពណ៌រូបភាពដោយផ្ទាល់ក្នុងកម្មវិធីរុករក។",
  },
  {
    slug: "css-and-frontend-color-tools",
    dbSlug: "css-and-frontend-color-tools",
    code: "cat_color_css",
    name: "CSS & Frontend Color Tools",
    nameKh: "ឧបករណ៍ពណ៌ CSS និងផ្នែកខាងមុខ",
    descEn:
      "Generate and validate CSS Color 4/5 values, custom properties, shadows, Tailwind/Bootstrap/MUI/Shadcn configs, SCSS/LESS/JS/TS tokens and SVG colours.",
    descKh: "បង្កើត និងផ្ទៀងផ្ទាត់តម្លៃពណ៌ CSS, អថេរ CSS, Tailwind, Bootstrap, MUI, Shadcn, SCSS, LESS, JS/TS និង SVG។",
  },
  {
    slug: "theme-and-design-color-tools",
    dbSlug: "theme-and-design-color-tools",
    code: "cat_color_theme",
    name: "Theme & Design Color Tools",
    nameKh: "ឧបករណ៍ពណ៌ស្បែក និងប្រព័ន្ធរចនា",
    descEn:
      "Create light/dark themes, semantic status tokens, W3C design tokens, interactive button states and data-visualization palettes.",
    descKh: "បង្កើតស្បែកពន្លឺ និងងងឹត ពណ៌អត្ថន័យ W3C Design Tokens ស្ថានភាពប៊ូតុង និងក្ដារលាយពណ៌សម្រាប់តារាងទិន្នន័យ។",
  },
  {
    slug: "color-analysis-and-comparison",
    dbSlug: "color-analysis-and-comparison",
    code: "cat_color_anlyz",
    name: "Color Analysis & Comparison",
    nameKh: "ឧបករណ៍វិភាគ និងប្រៀបធៀបពណ៌",
    descEn:
      "Measure Delta E (CIE76, CIE94, CIEDE2000), check wide-gamut membership and CSS Color 4 mapping, inspect channels, sort and deduplicate colour lists.",
    descKh: "វាស់ Delta E (CIE76, CIE94, CIEDE2000) ពិនិត្យដែនពណ៌ វិភាគឆានែល តម្រៀប និងលុបពណ៌ស្ទួន។",
  },
  {
    slug: "color-charts-and-references",
    dbSlug: "color-charts-and-references",
    code: "cat_color_chart",
    name: "Color Charts & References",
    nameKh: "តារាង និងឯកសារយោងពណ៌",
    descEn:
      "Browse CSS named colours, web-safe, Tailwind, Material, Bootstrap, approximate RAL Classic, Kelvin temperature, harmony and contrast charts.",
    descKh: "រុករកតារាងឈ្មោះពណ៌ CSS, Web-Safe, Tailwind, Material, Bootstrap, RAL, សីតុណ្ហភាពពណ៌ និងកម្រិតផ្ទុយ។",
  },
  {
    slug: "color-import-and-export",
    dbSlug: "color-import-and-export",
    code: "cat_color_io",
    name: "Color Import & Export",
    nameKh: "ឧបករណ៍នាំចូល និងនាំចេញពណ៌",
    descEn:
      "Export and import palettes across JSON, CSV, Excel, CSS, SCSS, LESS, SVG, PNG, PDF, Tailwind, JS/TS, W3C Design Tokens, ASE, ACO, GPL and Sketch.",
    descKh: "នាំចេញ និងនាំចូលក្ដារលាយពណ៌ជា JSON, CSV, Excel, CSS, SCSS, LESS, SVG, PNG, PDF, Design Tokens, ASE, ACO, GPL និង Sketch។",
  },
  {
    slug: "learning-and-references",
    dbSlug: "color-learning-and-references",
    code: "cat_color_ref",
    name: "Learning & References",
    nameKh: "ឯកសារសិក្សា និងយោងពណ៌",
    descEn:
      "Interactive technical references for colour theory, spaces (sRGB, Display P3, Lab, OKLCH), CSS Color 4/5, WCAG/APCA, colour blindness and design systems.",
    descKh: "ឯកសារសិក្សាបច្ចេកទេសអំពីទ្រឹស្តីពណ៌ លំហពណ៌ CSS Color 4/5, WCAG/APCA និងប្រព័ន្ធរចនាពណ៌។",
  },
];

export const LEGACY_MOVED: readonly { slug: string; name: string; groupSlug: string }[] = [
  { slug: "tints-and-shades-generator", name: "Tints and Shades Generator", groupSlug: "color-mixing-and-adjustment" },
  { slug: "color-contrast-matrix-checker", name: "Color Contrast Matrix Checker", groupSlug: "color-accessibility-tools" },
  { slug: "color-picker-inspector", name: "Color Picker & Inspector", groupSlug: "color-pickers-and-generators" },
];

export interface ManifestToolItem {
  slug: string;
  name: string;
  groupSlug: string;
}

export const ALL_COLOR_ITEMS: readonly ManifestToolItem[] = [...(toolsIndex as ManifestToolItem[]), ...LEGACY_MOVED];

export const GROUP_OF: Record<string, string> = Object.fromEntries(ALL_COLOR_ITEMS.map((t) => [t.slug, t.groupSlug]));
export const NAME_OF: Record<string, string> = Object.fromEntries(ALL_COLOR_ITEMS.map((t) => [t.slug, t.name]));
export const GROUP_META: Record<string, ColorGroupMeta> = Object.fromEntries(COLOR_GROUPS.map((g) => [g.slug, g]));
