/* Bilingual (EN + KH) descriptions for option names used across Color Tools. */
import type { ColorOption } from "@/tools/client/color/core/spec";

export type Pair = readonly [string, string];

const FIELD_DESC: Record<string, Pair> = {
  color: [
    "Input colour in HEX, RGB, HSL, OKLCH, Lab, Display P3 or CSS name format.",
    "ពណ៌បញ្ចូលក្នុងទម្រង់ HEX, RGB, HSL, OKLCH, Lab, Display P3 ឬឈ្មោះ CSS។",
  ],
  colors: ["One or more colours separated by new lines or semicolons (optional `name: value`).", "ពណ៌មួយ ឬច្រើនបំបែកដោយបន្ទាត់ថ្មី ឬសញ្ញា `;`។"],
  input: ["Source colour value(s) or palette text to parse or convert.", "តម្លៃពណ៌ ឬអត្ថបទក្ដារលាយពណ៌ដើមសម្រាប់បម្លែង។"],
  format: ["Target colour or export output format.", "ទម្រង់លទ្ធផលពណ៌ ឬទម្រង់នាំចេញ។"],
  precision: ["Number of decimal places for floating-point channel values.", "ចំនួនខ្ទង់ទសភាគសម្រាប់តម្លៃឆានែល។"],
  uppercase: ["Output hexadecimal letters in uppercase (#1E90FF).", "បង្ហាញតួអក្សរ HEX ជាអក្សរធំ (#1E90FF)។"],
  modernSyntax: ["Use CSS Color 4 space-separated syntax with slash alpha.", "ប្រើវាក្យសម្ព័ន្ធ CSS Color 4 ដកឃ្លា និងសញ្ញា `/` សម្រាប់អាល់ហ្វា។"],
  gamut: [
    "How out-of-sRGB colours are handled: CSS Color 4 OKLCH gamut mapping or direct clipping.",
    "របៀបគ្រប់គ្រងពណ៌ក្រៅដែន sRGB៖ បម្លែងតាម CSS Color 4 ឬកាត់ផ្ទាល់។",
  ],
  whitePoint: [
    "CIE reference illuminant (D65 for screens/sRGB, D50 for CSS Lab/print PCS).",
    "ចំណុចពន្លឺយោង CIE (D65 សម្រាប់អេក្រង់ ឬ D50 សម្រាប់ CSS Lab/បោះពុម្ព)។",
  ],
  seed: ["Optional text seed for deterministic, repeatable colour generation.", "តម្លៃគ្រាប់ពូជស្រេចចិត្តសម្រាប់បង្កើតពណ៌ដដែលៗ។"],
  count: ["Number of colours or entries to generate or return.", "ចំនួនពណ៌ ឬធាតុដែលត្រូវបង្កើត ឬបង្ហាញ។"],
  steps: ["Number of intermediate steps or stops to produce.", "ចំនួនជំហានកណ្ដាលដែលត្រូវបង្កើត។"],
  space: [
    "Colour interpolation or adjustment space (e.g. oklab, oklch, hsl, lrgb, rgb).",
    "លំហពណ៌សម្រាប់លាយ ឬកែសម្រួល (ឧ. oklab, oklch, hsl, lrgb)។",
  ],
  style: [
    "Visual style profile (pastel, neon, dark, light, warm, cool, neutral, vintage, earth, web-safe).",
    "រចនាប័ទ្មពណ៌ (pastel, neon, dark, light, warm, cool ជាដើម)។",
  ],
  mode: ["Operation or theme mode.", "របៀបដំណើរការ ឬរបៀបស្បែក។"],
  foreground: ["Foreground or text colour.", "ពណ៌ផ្នែកខាងមុខ ឬពណ៌អក្សរ។"],
  background: ["Background or surface colour.", "ពណ៌ផ្ទៃខាងក្រោយ។"],
  text: ["Text colour or source snippet to inspect.", "ពណ៌អក្សរ ឬអត្ថបទដើមសម្រាប់ពិនិត្យ។"],
  target: ["Target contrast ratio (WCAG 3:1, 4.5:1 or 7:1) or target colour.", "កម្រិតផ្ទុយគោលដៅ (WCAG 3:1, 4.5:1 ឬ 7:1) ឬពណ៌គោលដៅ។"],
  stops: ["Gradient colour stops, one per line with optional percentage position.", "ចំណុចពណ៌ជម្រាល មួយក្នុងមួយបន្ទាត់ ជាមួយទីតាំងភាគរយស្រេចចិត្ត។"],
  gradient: ["CSS gradient expression or stop list.", "កន្សោម CSS gradient ឬបញ្ជីចំណុចពណ៌។"],
  angle: ["Gradient direction angle in degrees (0deg = up, 90deg = right).", "មុំទិសដៅពណ៌ជម្រាលគិតជាដឺក្រេ (0deg = ឡើងលើ, 90deg = ស្ដាំ)។"],
  interpolation: ["CSS Color 4 gradient interpolation colour space.", "លំហពណ៌សម្រាប់លាយពណ៌ជម្រាល CSS Color 4។"],
  amount: ["Adjustment amount (positive increases, negative decreases).", "បរិមាណកែសម្រួល (វិជ្ជមានបង្កើន អវិជ្ជមានបន្ថយ)។"],
  ratio: ["Mix ratio percentage toward the second colour.", "សមាមាត្រភាគរយនៃការលាយទៅពណ៌ទីពីរ។"],
  severity: ["Colour vision deficiency simulation strength from 0 (none) to 1 (dichromacy).", "កម្រិតក្លែងធ្វើភាពខ្វះការមើលឃើញពណ៌ពី 0 ដល់ 1។"],
  method: ["Algorithm or matrix method to use.", "ក្បួនដោះស្រាយ ឬម៉ាទ្រីសដែលត្រូវប្រើ។"],
  sampleImage: ["Built-in local sample image used when no file is uploaded.", "រូបភាពគំរូក្នុងកម្មវិធីរុករកនៅពេលមិនទាន់ផ្ទុកឯកសារឡើង។"],
  search: ["Filter entries by keyword, colour name or code.", "ត្រងធាតុតាមពាក្យគន្លឹះ ឈ្មោះពណ៌ ឬកូដ។"],
  name: ["Base token or palette name used in generated identifiers and filenames.", "ឈ្មោះមូលដ្ឋានសម្រាប់អថេរ និងឈ្មោះឯកសារ។"],
  brand: ["Primary brand colour used to derive the theme or palette.", "ពណ៌ម៉ាកយីហោចម្បងសម្រាប់បង្កើតស្បែក ឬក្ដារលាយពណ៌។"],
  base: ["Starting base colour for derivation or filtering.", "ពណ៌មូលដ្ឋានចាប់ផ្ដើម។"],
  svg: ["SVG markup to extract or replace colours in.", "កូដ SVG សម្រាប់ទាញយក ឬជំនួសពណ៌។"],
  base64: ["Base64-encoded binary swatch bytes when not uploading a file.", "ទិន្នន័យ binary បម្លែងជា base64 ពេលមិនផ្ទុកឯកសារ។"],
};

export function describeColorOption(opt: ColorOption): Pair {
  if (FIELD_DESC[opt.name]) return FIELD_DESC[opt.name];
  const readable = opt.name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  const range = opt.min !== undefined || opt.max !== undefined ? ` (${opt.min ?? ""}..${opt.max ?? ""})` : "";
  return [`Configure ${readable}${range} for this colour operation.`, `កំណត់តម្លៃ ${readable}${range} សម្រាប់ដំណើរការពណ៌នេះ។`];
}
