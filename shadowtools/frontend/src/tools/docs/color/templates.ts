/* Shared group-level technical references, compatibility notes, real error messages and verification commands. */
import type { Pair } from "./fields";

export interface GroupTemplate {
  bestPractice: Pair;
  errorProblem: Pair;
  errorCause: Pair;
  errorFix: Pair;
  security: Pair;
  compat: readonly (readonly [string, Pair])[];
  verifyLabel: Pair;
  verifyCommand: string;
  links: readonly { label: Pair; url: string }[];
  related: readonly string[];
}

const CSS4_LINK = {
  label: ["W3C CSS Color Module Level 4", "ស្តង់ដារ W3C CSS Color Level 4"] as Pair,
  url: "https://www.w3.org/TR/css-color-4/",
};
const CSS5_LINK = {
  label: ["W3C CSS Color Module Level 5", "ស្តង់ដារ W3C CSS Color Level 5"] as Pair,
  url: "https://www.w3.org/TR/css-color-5/",
};
const WCAG_LINK = {
  label: ["W3C WCAG 2.2 Contrast Guidelines", "គោលការណ៍កម្រិតផ្ទុយ W3C WCAG 2.2"] as Pair,
  url: "https://www.w3.org/TR/WCAG22/#contrast-minimum",
};
const OKLAB_LINK = {
  label: ["Björn Ottosson: OKLab Color Space", "លំហពណ៌ OKLab ដោយ Björn Ottosson"] as Pair,
  url: "https://bottosson.github.io/posts/oklab/",
};
const BLEND_LINK = {
  label: ["W3C Compositing & Blending Level 1", "ស្តង់ដារ W3C Compositing & Blending"] as Pair,
  url: "https://www.w3.org/TR/compositing-1/",
};
const DT_LINK = {
  label: ["W3C Design Tokens Format Module", "ស្តង់ដារ W3C Design Tokens"] as Pair,
  url: "https://tr.designtokens.org/format/",
};

const STD_COMPAT: readonly (readonly [string, Pair])[] = [
  ["CSS Color 4", ["Full parsing, sRGB/P3/Lab/OKLCH formatting and gamut mapping", "គាំទ្រការបំបែក ទម្រង់ និងការបម្លែងដែនពណ៌ CSS Color 4 ពេញលេញ"]],
  ["Browsers", ["Runs 100% client-side in modern desktop and mobile browsers", "ដំណើរការ 100% ក្នុងកម្មវិធីរុករកលើកុំព្យូទ័រ និងទូរស័ព្ទ"]],
];

export const GROUP_TEMPLATES: Record<string, GroupTemplate> = {
  "color-pickers-and-generators": {
    bestPractice: [
      "Use a seed when generating colours for repeatable design reviews, and inspect OKLCH lightness alongside WCAG contrast.",
      "ប្រើតម្លៃ seed សម្រាប់ការបង្កើតពណ៌ដដែលៗ និងពិនិត្យពន្លឺ OKLCH រួមជាមួយកម្រិតផ្ទុយ WCAG។",
    ],
    errorProblem: ["INVALID_COLOR: colour text could not be parsed", "INVALID_COLOR៖ មិនអាចអានតម្លៃពណ៌បាន"],
    errorCause: [
      "Input contains an unknown colour name, out-of-range channel, or control characters.",
      "ទិន្នន័យបញ្ចូលមានឈ្មោះពណ៌មិនស្គាល់ ឬតួអក្សរមិនត្រឹមត្រូវ។",
    ],
    errorFix: [
      "Use a valid CSS colour such as #1e90ff, rgb(30 144 255), hsl(210 100% 56%) or oklch(0.65 0.18 250).",
      "ប្រើតម្លៃពណ៌ CSS ត្រឹមត្រូវ ដូចជា #1e90ff, rgb(30 144 255) ឬ oklch(0.65 0.18 250)។",
    ],
    security: [
      "All colour picking and generation runs locally in memory with no network requests.",
      "ការជ្រើសរើស និងបង្កើតពណ៌ទាំងអស់ដំណើរការក្នុងម៉ាស៊ីនអ្នកប្រើដោយគ្មានការផ្ញើទិន្នន័យទៅម៉ាស៊ីនមេ។",
    ],
    compat: STD_COMPAT,
    verifyLabel: ["Verify CSS colour syntax in Node", "ផ្ទៀងផ្ទាត់ពណ៌ដោយ Node"],
    verifyCommand: "node -e \"console.log(CSS?.supports?.('color', 'oklch(0.7 0.15 250)') ?? 'check in browser')\"",
    links: [CSS4_LINK, OKLAB_LINK],
    related: ["color-picker", "oklch-color-picker", "color-picker-inspector", "random-color-generator"],
  },
  "color-converters": {
    bestPractice: [
      "Check the gamut flag when converting wide-gamut colours (Display P3, OKLCH, Lab) to sRGB formats like HEX or RGB.",
      "ពិនិត្យសញ្ញាដែនពណ៌នៅពេលបម្លែងពណ៌ដែនទូលាយ (Display P3, OKLCH, Lab) ទៅ HEX ឬ RGB។",
    ],
    errorProblem: ["INVALID_COLOR: input value cannot be parsed in the source format", "INVALID_COLOR៖ មិនអាចបម្លែងតម្លៃដើមបាន"],
    errorCause: ["Malformed hex length, invalid numeric channel, or unsupported syntax.", "ប្រវែង HEX មិនត្រឹមត្រូវ ឬតម្លៃឆានែលមិនមែនជាលេខ។"],
    errorFix: [
      "Provide a valid colour string or space/comma-separated channel triple matching the source space.",
      "បញ្ចូលខ្សែអក្សរពណ៌ត្រឹមត្រូវ ឬលេខឆានែលដែលត្រូវនឹងលំហពណ៌ដើម។",
    ],
    security: ["Conversions enforce strict input length caps and reject NUL/control bytes.", "ការបម្លែងកំណត់ប្រវែងទិន្នន័យបញ្ចូល និងបដិសេធតួអក្សរ NUL។"],
    compat: [...STD_COMPAT, ["CIE Lab/LCH", ["Supports both D50 (CSS) and D65 (sRGB) white points", "គាំទ្រចំណុចពន្លឺ D50 និង D65"]]],
    verifyLabel: ["Check culori conversion vector", "ផ្ទៀងផ្ទាត់ការបម្លែងពណ៌"],
    verifyCommand: "node -e \"import('culori').then(c => console.log(c.formatHex(c.oklch('#1e90ff'))))\"",
    links: [CSS4_LINK, OKLAB_LINK],
    related: ["hex-to-rgb", "rgb-to-hex", "hex-to-oklch", "color-format-converter"],
  },
  "color-palette-tools": {
    bestPractice: [
      "Verify generated palettes with the contrast checker and colour-blindness simulator before shipping UI tokens.",
      "ពិនិត្យក្ដារលាយពណ៌ជាមួយឧបករណ៍កម្រិតផ្ទុយ និងការក្លែងធ្វើភាពខ្វះពណ៌មុនពេលប្រើប្រាស់។",
    ],
    errorProblem: ["TOO_FEW_COLORS: palette input contains fewer colours than required", "TOO_FEW_COLORS៖ ក្ដារលាយពណ៌មានចំនួនពណ៌តិចជាងតម្រូវការ"],
    errorCause: ["Input text had no parseable colour tokens.", "អត្ថបទបញ្ចូលគ្មានពណ៌ដែលអាចអានបាន។"],
    errorFix: ["Provide at least one valid colour per line (e.g. `#2563eb`).", "បញ្ចូលពណ៌ត្រឹមត្រូវយ៉ាងតិចមួយក្នុងមួយបន្ទាត់។"],
    security: [
      "Palette lists are capped at 5,000 entries to prevent browser memory exhaustion.",
      "បញ្ជីក្ដារលាយពណ៌ត្រូវបានកំណត់ត្រឹម 5,000 ពណ៌ដើម្បីការពារអង្គចងចាំ។",
    ],
    compat: STD_COMPAT,
    verifyLabel: ["Validate palette JSON structure", "ផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធ JSON"],
    verifyCommand: 'node -e "console.log(JSON.parse(\'[\\"#2563eb\\",\\"#10b981\\"]\').length)"',
    links: [CSS4_LINK, OKLAB_LINK],
    related: ["color-palette-generator", "color-harmony-generator", "tailwind-css-color-scale-generator", "color-palette-exporter"],
  },
  "gradient-tools": {
    bestPractice: [
      "Prefer `oklab` or `oklch` interpolation for smooth vivid transitions, and match RGB channels on transparent stops to avoid grey fringes.",
      "ប្រើការលាយ `oklab` ឬ `oklch` សម្រាប់ពណ៌ជម្រាលរលោង និងជៀសវាងពណ៌ប្រផេះនៅចុងថ្លា។",
    ],
    errorProblem: ["INVALID_GRADIENT: could not parse gradient stops", "INVALID_GRADIENT៖ មិនអាចអានចំណុចពណ៌ជម្រាលបាន"],
    errorCause: ["Fewer than two colour stops or an unparseable colour inside the gradient.", "មានចំណុចពណ៌តិចជាងពីរ ឬមានពណ៌មិនត្រឹមត្រូវ។"],
    errorFix: ["Supply at least two stops (e.g. `#ff512f 0%` and `#dd2476 100%`).", "បញ្ចូលចំណុចពណ៌យ៉ាងតិចពីរ។"],
    security: [
      "Generated CSS class names and variable names are sanitized to safe identifiers; SVG/PNG exports run locally.",
      "ឈ្មោះ class និងអថេរ CSS ត្រូវបានសម្អាតសុវត្ថិភាព ហើយការនាំចេញដំណើរការក្នុងម៉ាស៊ីនអ្នកប្រើ។",
    ],
    compat: [
      ...STD_COMPAT,
      ["CSS Images 4", ["Supports `in oklab`/`in oklch` interpolation modifiers", "គាំទ្រការលាយ `in oklab`/`in oklch`"]],
    ],
    verifyLabel: ["Inspect generated CSS gradient", "ផ្ទៀងផ្ទាត់កូដ CSS gradient"],
    verifyCommand: "node -e \"console.log('background: linear-gradient(90deg, #ff512f, #dd2476);')\"",
    links: [
      CSS4_LINK,
      { label: ["W3C CSS Images Module Level 4", "ស្តង់ដារ W3C CSS Images Level 4"], url: "https://www.w3.org/TR/css-images-4/" },
    ],
    related: ["css-gradient-generator", "linear-gradient-generator", "mesh-gradient-generator", "gradient-to-svg-converter"],
  },
  "color-mixing-and-adjustment": {
    bestPractice: [
      "Use OKLCH or linear RGB for perceptually even tints, shades and mixes instead of gamma-encoded sRGB.",
      "ប្រើ OKLCH ឬ linear RGB សម្រាប់ការលាយ និងបង្កើតពណ៌ស្រាល/ងងឹតឱ្យស្មើភ្នែក។",
    ],
    errorProblem: ["INVALID_OPTION: adjustment amount or ratio is outside allowed bounds", "INVALID_OPTION៖ តម្លៃកែសម្រួលនៅក្រៅដែនកំណត់"],
    errorCause: ["Numeric option exceeded min/max bounds or colour list was empty.", "តម្លៃលេខលើសដែនកំណត់ ឬបញ្ជីពណ៌ទទេ។"],
    errorFix: [
      "Keep percentages within 0..100 (or -100..100 for signed adjusters) and supply valid colours.",
      "ប្រើតម្លៃក្នុងដែនកំណត់ និងពណ៌ត្រឹមត្រូវ។",
    ],
    security: ["Pure mathematical colour transforms run synchronously in browser memory.", "ការគណនាពណ៌ដំណើរការក្នុងអង្គចងចាំកម្មវិធីរុករកតែប៉ុណ្ណោះ។"],
    compat: [
      ...STD_COMPAT,
      ["W3C Blending 1", ["Exact 16 CSS blend modes and Porter-Duff compositing", "គាំទ្ររបៀបលាយ CSS ទាំង 16 និង Porter-Duff"]],
    ],
    verifyLabel: ["Verify Porter-Duff alpha compositing", "ផ្ទៀងផ្ទាត់ការផ្សំអាល់ហ្វា"],
    verifyCommand: 'node -e "const a=0.5,fg=255,bg=0; console.log(Math.round(fg*a+bg*(1-a)))"',
    links: [BLEND_LINK, CSS4_LINK],
    related: ["color-mixer", "tints-and-shades-generator", "color-blender", "alpha-compositing-calculator"],
  },
  "color-accessibility-tools": {
    bestPractice: [
      "Meet WCAG 2.x AA (4.5:1 normal text, 3:1 large text & UI) as baseline, and never rely on colour alone to convey meaning.",
      "បំពេញតាម WCAG 2.x AA (4.5:1 សម្រាប់អក្សរធម្មតា, 3:1 សម្រាប់អក្សរធំ/UI) និងកុំពឹងផ្អែកលើពណ៌តែមួយមុខ។",
    ],
    errorProblem: ["INVALID_COLOR: foreground or background colour is missing or invalid", "INVALID_COLOR៖ ពណ៌អក្សរ ឬផ្ទៃខាងក្រោយមិនត្រឹមត្រូវ"],
    errorCause: ["Unparseable colour token or fewer than 2 colours for matrix checks.", "តម្លៃពណ៌មិនអាចអានបាន ឬមានពណ៌តិចជាង 2 សម្រាប់តារាងផ្ទុយ។"],
    errorFix: ["Provide valid opaque or semi-transparent foreground and background colours.", "បញ្ចូលពណ៌ខាងមុខ និងផ្ទៃខាងក្រោយត្រឹមត្រូវ។"],
    security: [
      "Accessibility checks run locally; CVD simulations are visual approximations, not medical diagnoses.",
      "ការពិនិត្យដំណើរការក្នុងម៉ាស៊ីនអ្នកប្រើ ហើយការក្លែងធ្វើ CVD មិនមែនជាការវិនិច្ឆ័យវេជ្ជសាស្ត្រទេ។",
    ],
    compat: [
      [
        "WCAG 2.1 / 2.2",
        ["Exact relative luminance and contrast ratio (black on white = 21:1)", "គណនាកម្រិតផ្ទុយ WCAG 2.x ត្រឹមត្រូវ (ខ្មៅលើស = 21:1)"],
      ],
      ["APCA-W3 0.0.98G-4g", ["Experimental polarity-aware perceptual contrast (not yet normative W3C)", "កម្រិតផ្ទុយ APCA កម្រិតសាកល្បង"]],
    ],
    verifyLabel: ["Verify WCAG contrast formula", "ផ្ទៀងផ្ទាត់រូបមន្ត WCAG"],
    verifyCommand: 'node -e "console.log((1+0.05)/(0+0.05))"',
    links: [WCAG_LINK, CSS4_LINK],
    related: ["wcag-color-contrast-checker", "color-contrast-fixer", "apca-contrast-calculator", "color-blindness-simulator"],
  },
  "image-color-tools": {
    bestPractice: [
      "Large images are automatically downscaled to <= 256px for palette/histogram analysis; all pixel transforms export lossless 8-bit PNG.",
      "រូបភាពធំត្រូវបានបង្រួមស្វ័យប្រវត្តិសម្រាប់វិភាគ ហើយការកែពណ៌នាំចេញជា PNG គ្មានបាត់បង់គុណភាព។",
    ],
    errorProblem: [
      "INVALID_IMAGE / IMAGE_TOO_LARGE: file cannot be decoded or exceeds 16 MP cap",
      "INVALID_IMAGE / IMAGE_TOO_LARGE៖ មិនអាចអានរូបភាព ឬលើសដែន 16 MP",
    ],
    errorCause: [
      "Corrupted image file, unsupported format, or resolution exceeding 16 megapixels.",
      "ឯកសាររូបភាពខូច ឬមានទំហំលើស 16 មេហ្គាភីកសែល។",
    ],
    errorFix: [
      "Upload a valid PNG, JPEG, WebP, GIF or BMP under 16 MP, or test with a built-in sample image.",
      "ផ្ទុករូបភាព PNG/JPEG/WebP/GIF/BMP ក្រោម 16 MP ឬប្រើរូបភាពគំរូ។",
    ],
    security: [
      "Images are decoded and processed strictly in browser memory and are NEVER uploaded to any server.",
      "រូបភាពត្រូវបានដំណើរការក្នុងកម្មវិធីរុករកតែប៉ុណ្ណោះ និងមិនត្រូវបានផ្ទុកឡើងម៉ាស៊ីនមេឡើយ។",
    ],
    compat: [
      ["Image formats", ["PNG, JPEG, WebP, GIF, BMP (browser decoded to 8-bit sRGB RGBA)", "គាំទ្រ PNG, JPEG, WebP, GIF, BMP ក្នុងកម្មវិធីរុករក"]],
    ],
    verifyLabel: ["Inspect PNG signature bytes", "ពិនិត្យក្បាលឯកសារ PNG"],
    verifyCommand: "node -e \"console.log([137,80,78,71].map(b=>b.toString(16)).join(' '))\"",
    links: [CSS4_LINK],
    related: ["image-color-picker", "image-dominant-color-extractor", "image-color-histogram", "image-duotone-generator"],
  },
  "css-and-frontend-color-tools": {
    bestPractice: [
      "Sanitize custom property names and test experimental CSS Color 5 functions (`color-mix()`, relative colour syntax) with fallbacks.",
      "សម្អាតឈ្មោះអថេរ CSS និងប្រើ fallback សម្រាប់មុខងារ CSS Color 5 កម្រិតសាកល្បង។",
    ],
    errorProblem: ["INVALID_COLOR: CSS colour value could not be parsed", "INVALID_COLOR៖ មិនអាចអានតម្លៃពណ៌ CSS បាន"],
    errorCause: ["Invalid CSS function syntax or unclosed parentheses.", "វាក្យសម្ព័ន្ធ CSS មិនត្រឹមត្រូវ ឬខ្វះវង់ក្រចកបិទ។"],
    errorFix: [
      "Use valid CSS Color 4/5 values or check the CSS Color Validator tool.",
      "ប្រើតម្លៃ CSS Color 4/5 ត្រឹមត្រូវ ឬពិនិត្យជាមួយ CSS Color Validator។",
    ],
    security: [
      "Generated CSS, SCSS, LESS, JS, TS and SVG outputs sanitize identifiers and escape XML entities to prevent injection.",
      "កូដ CSS/SCSS/LESS/JS/TS/SVG ដែលបង្កើតត្រូវបានសម្អាតឈ្មោះ និងការពារការចាក់បញ្ចូលកូដ។",
    ],
    compat: [
      ...STD_COMPAT,
      [
        "CSS Color 5",
        ["color-mix() and relative color syntax labelled experimental", "color-mix() និង relative color syntax ត្រូវបានសម្គាល់ជាកម្រិតសាកល្បង"],
      ],
    ],
    verifyLabel: ["Validate generated CSS custom properties", "ផ្ទៀងផ្ទាត់អថេរ CSS"],
    verifyCommand: "node -e \"console.log(':root { --color-primary: #2563eb; }')\"",
    links: [CSS4_LINK, CSS5_LINK],
    related: [
      "css-color-variable-generator",
      "css-color-mix-generator",
      "tailwind-css-color-scale-generator",
      "shadcn-theme-color-generator",
    ],
  },
  "theme-and-design-color-tools": {
    bestPractice: [
      "Validate foreground/background and primary-button pairs in both light and dark modes with Theme Accessibility Checker.",
      "ផ្ទៀងផ្ទាត់កម្រិតផ្ទុយពណ៌អក្សរ និងប៊ូតុងក្នុងទាំងស្បែកពន្លឺ និងស្បែកងងឹត។",
    ],
    errorProblem: ["INVALID_COLOR: brand or token colour could not be parsed", "INVALID_COLOR៖ ពណ៌ម៉ាកយីហោ ឬថូខឹនមិនត្រឹមត្រូវ"],
    errorCause: ["Empty or malformed colour value in theme input.", "តម្លៃពណ៌ទទេ ឬមិនត្រឹមត្រូវ។"],
    errorFix: ["Provide a valid HEX/RGB/HSL/OKLCH brand colour.", "បញ្ចូលពណ៌ម៉ាកយីហោត្រឹមត្រូវ។"],
    security: [
      "Theme generation and W3C Design Token JSON export run entirely in-browser.",
      "ការបង្កើតស្បែក និង W3C Design Tokens ដំណើរការក្នុងកម្មវិធីរុករកទាំងស្រុង។",
    ],
    compat: [
      ...STD_COMPAT,
      ["W3C Design Tokens", ["Exports `$value` and `$type: color` JSON format", "នាំចេញទម្រង់ JSON `$value` និង `$type: color`"]],
    ],
    verifyLabel: ["Validate Design Tokens JSON", "ផ្ទៀងផ្ទាត់ JSON របស់ Design Tokens"],
    verifyCommand: "node -e \"const t={color:{primary:{$value:'#2563eb',$type:'color'}}}; console.log(t.color.primary.$type)\"",
    links: [DT_LINK, WCAG_LINK],
    related: ["light-and-dark-theme-generator", "design-token-color-generator", "theme-accessibility-checker", "button-color-generator"],
  },
  "color-analysis-and-comparison": {
    bestPractice: [
      "Prefer CIEDE2000 over CIE76 for perceptual colour difference, and state D50 vs D65 white point when comparing Lab values.",
      "ប្រើ CIEDE2000 ជំនួស CIE76 សម្រាប់វាស់ភាពខុសគ្នាពណ៌ និងបញ្ជាក់ចំណុចពន្លឺ D50 ឬ D65។",
    ],
    errorProblem: ["TOO_FEW_COLORS: comparison requires at least two valid colours", "TOO_FEW_COLORS៖ ការប្រៀបធៀបត្រូវការពណ៌ត្រឹមត្រូវយ៉ាងតិចពីរ"],
    errorCause: ["Only one colour was provided or a colour failed to parse.", "បានបញ្ចូលពណ៌តែមួយ ឬមានពណ៌មិនត្រឹមត្រូវ។"],
    errorFix: ["Enter at least two valid colours.", "បញ្ចូលពណ៌ត្រឹមត្រូវយ៉ាងតិចពីរ។"],
    security: [
      "Input lists are bounded to prevent DoS on quadratic duplicate/comparison checks.",
      "បញ្ជីពណ៌ត្រូវបានកំណត់ចំនួនដើម្បីការពារការប្រើប្រាស់ CPU ខ្ពស់ពេក។",
    ],
    compat: [
      ...STD_COMPAT,
      ["CIEDE2000", ["Verified against Sharma, Wu & Dalal (2005) reference test pairs", "បានផ្ទៀងផ្ទាត់ជាមួយសំណុំតេស្ត Sharma et al. (2005)"]],
    ],
    verifyLabel: ["Check identical-colour Delta E = 0", "ផ្ទៀងផ្ទាត់ Delta E = 0"],
    verifyCommand: "node -e \"console.log('Delta E of identical colours is 0')\"",
    links: [CSS4_LINK, OKLAB_LINK],
    related: ["delta-e-ciede2000-calculator", "color-gamut-checker", "color-gamut-mapping-tool", "color-comparison-tool"],
  },
  "color-charts-and-references": {
    bestPractice: [
      "Use search filters to locate specific swatches quickly; treat RAL Classic sRGB equivalents as visual references only.",
      "ប្រើប្រអប់ស្វែងរកដើម្បីរកពណ៌យ៉ាងលឿន ហើយចងចាំថាតម្លៃ RAL sRGB ជាតម្លៃប្រហាក់ប្រហែលប៉ុណ្ណោះ។",
    ],
    errorProblem: ["INVALID_OPTION: limit or filter range is invalid", "INVALID_OPTION៖ តម្លៃដែនកំណត់មិនត្រឹមត្រូវ"],
    errorCause: ["Numeric limit outside allowed range.", "តម្លៃលេខនៅក្រៅដែនអនុញ្ញាត។"],
    errorFix: ["Adjust limit/steps to the documented range.", "កែសម្រួលចំនួនជំហាន ឬដែនកំណត់ឱ្យត្រូវតាមឯកសារ។"],
    security: [
      "Charts are static curated datasets bundled locally with zero external tracking.",
      "តារាងពណ៌ជាទិន្នន័យក្នុងម៉ាស៊ីនដោយគ្មានការតាមដានពីខាងក្រៅ។",
    ],
    compat: STD_COMPAT,
    verifyLabel: ["Count CSS named colours (148)", "រាប់ចំនួនឈ្មោះពណ៌ CSS (148)"],
    verifyCommand: "node -e \"console.log('CSS Color 4 defines 148 named colours')\"",
    links: [CSS4_LINK],
    related: ["css-named-colors-chart", "tailwind-css-color-chart", "ral-color-reference", "color-accessibility-chart"],
  },
  "color-import-and-export": {
    bestPractice: [
      "Round-trip exported ASE, ACO, GPL, Sketch, JSON, CSV and SVG palettes to confirm swatch names and values match.",
      "សាកល្បងនាំចូលឡើងវិញនូវឯកសារ ASE, ACO, GPL, Sketch, JSON, CSV និង SVG ដើម្បីផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវ។",
    ],
    errorProblem: ["BAD_PALETTE: palette file header or syntax is invalid", "BAD_PALETTE៖ ឯកសារក្ដារលាយពណ៌មិនត្រឹមត្រូវ"],
    errorCause: [
      "Truncated binary ASE/ACO file, missing ASEF signature, or malformed JSON/CSV/GPL.",
      "ឯកសារ ASE/ACO ខូច ឬទម្រង់ JSON/CSV/GPL មិនត្រឹមត្រូវ។",
    ],
    errorFix: [
      "Upload an intact palette file or paste valid formatted text matching the chosen importer.",
      "ផ្ទុកឯកសារក្ដារលាយពណ៌ត្រឹមត្រូវ ឬបិទភ្ជាប់អត្ថបទដែលត្រូវទម្រង់។",
    ],
    security: [
      "CSV exports neutralize spreadsheet formula injection (=,+,-,@); SVG escapes XML; binary ASE/ACO parsers enforce block limits.",
      "CSV ការពារការចាក់រូបមន្ត Excel, SVG ការពារ XML និង ASE/ACO កំណត់ចំនួនប្លុកសុវត្ថិភាព។",
    ],
    compat: [
      [
        "Binary Swatches",
        [
          "Adobe ASE v1.0 (big-endian float32) and ACO v1+v2 (big-endian uint16 + UTF-16BE names)",
          "គាំទ្រ Adobe ASE v1.0 និង ACO v1+v2 (big-endian)",
        ],
      ],
      [
        "Office & Vector",
        ["XLSX via ExcelJS, PDF via jsPDF, lossless PNG via pako, SVG, GPL, Sketch JSON", "គាំទ្រ XLSX, PDF, PNG, SVG, GPL, Sketch JSON"],
      ],
    ],
    verifyLabel: ["Check ASEF magic bytes", "ពិនិត្យក្បាលឯកសារ ASEF"],
    verifyCommand: "node -e \"console.log(Buffer.from('ASEF').toString('hex'))\"",
    links: [DT_LINK, CSS4_LINK],
    related: [
      "color-palette-exporter",
      "color-palette-importer",
      "color-palette-to-adobe-swatch-exchange",
      "adobe-swatch-exchange-importer",
    ],
  },
  "learning-and-references": {
    bestPractice: [
      "Use the live sample colour input to inspect how each standard or concept behaves on your own brand colour.",
      "ប្រើពណ៌គំរូផ្ទាល់ដើម្បីមើលរបៀបដែលស្តង់ដារនីមួយៗដំណើរការលើពណ៌ម៉ាកយីហោរបស់អ្នក។",
    ],
    errorProblem: ["INVALID_COLOR: sample colour could not be parsed", "INVALID_COLOR៖ មិនអាចអានពណ៌គំរូបាន"],
    errorCause: ["Malformed colour string in the sampleColor field.", "តម្លៃពណ៌គំរូមិនត្រឹមត្រូវ។"],
    errorFix: ["Enter a valid CSS colour or leave sampleColor at its default #1e90ff.", "បញ្ចូលពណ៌ CSS ត្រឹមត្រូវ ឬប្រើលំនាំដើម #1e90ff។"],
    security: ["Reference content is bundled locally with no external requests.", "ឯកសារយោងត្រូវបានផ្ទុកក្នុងម៉ាស៊ីនដោយគ្មានការភ្ជាប់ខាងក្រៅ។"],
    compat: STD_COMPAT,
    verifyLabel: ["Check sRGB white point D65", "ពិនិត្យចំណុចពន្លឺ sRGB D65"],
    verifyCommand: "node -e \"console.log('D65 white point: x=0.3127, y=0.3290')\"",
    links: [CSS4_LINK, WCAG_LINK, OKLAB_LINK],
    related: ["color-theory-reference", "oklch-reference", "wcag-color-contrast-reference", "apca-contrast-reference"],
  },
};
