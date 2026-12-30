/* Khmer for the per-row `term` / `detail` prose of the reference tools and for the descriptive palette names.
 * Looked up by exact English text in khText(); code, formulas and standard names stay as they are. */

export const ROWS_KH: Record<string, string> = {
  "Additive primaries (RGB)": "ពណ៌ចម្បងបូក (RGB)",
  "Red, Green, and Blue light sum toward white (#ffffff) on emissive displays.":
    "ពន្លឺក្រហម បៃតង និងខៀវ បូកបញ្ចូលគ្នាឆ្ពោះទៅរកពណ៌ស (#ffffff) លើអេក្រង់ដែលបញ្ចេញពន្លឺ។",
  "Subtractive primaries (CMY/K)": "ពណ៌ចម្បងដក (CMY/K)",
  "Cyan, Magenta, and Yellow inks absorb light; Black (K) deepens shadows and saves ink.":
    "ទឹកថ្នាំស៊ីអាន ម៉ាហ្សិនតា និងលឿង ស្រូបពន្លឺ។ ពណ៌ខ្មៅ (K) ធ្វើឲ្យស្រមោលកាន់តែងងឹត និងសន្សំទឹកថ្នាំ។",
  "Hue, Chroma, Lightness": "លាំពណ៌ ក្រូម៉ា និងភាពភ្លឺ",
  "Perceptual coordinates separate angle around the wheel (H), colourfulness (C), and perceived brightness (L).":
    "កូអរដោនេតាមការយល់ឃើញ បំបែកមុំជុំវិញរង្វង់ពណ៌ (H) ភាពស្រស់ពណ៌ (C) និងកម្រិតភ្លឺដែលមើលឃើញ (L)។",
  "Simultaneous contrast": "កម្រិតផ្ទុយក្នុងពេលតែមួយ",
  "A colour appears lighter on a dark surround and warmer next to a cool surround.":
    "ពណ៌មួយមើលទៅភ្លឺជាងនៅលើផ្ទៃខាងក្រោយងងឹត ហើយក្តៅជាងនៅក្បែរពណ៌ត្រជាក់។",
  sRGB: "sRGB",
  "Default web colour space with D65 white point and piecewise gamma (~2.2).": "លំហពណ៌លំនាំដើមនៃគេហទំព័រ មានចំណុចសបែប D65 និងហ្គាម៉ាជាចំណែកៗ (~2.2)។",
  "Display P3": "Display P3",
  "Wide-gamut RGB space (~25% larger than sRGB) used on modern Apple and HDR displays.":
    "លំហ RGB ជួរទូលាយ (ធំជាង sRGB ប្រហែល 25%) ប្រើលើអេក្រង់ Apple ទំនើប និងអេក្រង់ HDR។",
  "CIE XYZ / Lab / LCH": "CIE XYZ / Lab / LCH",
  "Device-independent spaces based on CIE 1931 observer; CSS Lab uses D50 white point.":
    "លំហមិនអាស្រ័យលើឧបករណ៍ ផ្អែកលើអ្នកសង្កេត CIE 1931។ Lab របស់ CSS ប្រើចំណុចសបែប D50។",
  "OKLab / OKLCH": "OKLab / OKLCH",
  "Modern perceptual space by Björn Ottosson (2020) with uniform hue linearity.":
    "លំហតាមការយល់ឃើញទំនើបដោយ Björn Ottosson (2020) ដែលលាំពណ៌មានលីនេអ៊ែរស្មើគ្នា។",
  "#RRGGBB (6-digit)": "#RRGGBB (6 ខ្ទង់)",
  "Two hex digits (00..ff = 0..255) per Red, Green, Blue channel.": "លេខគោលដប់ប្រាំមួយពីរខ្ទង់ (00..ff = 0..255) ក្នុងមួយឆានែល ក្រហម បៃតង ខៀវ។",
  "#RGB (3-digit shorthand)": "#RGB (អក្សរកាត់ 3 ខ្ទង់)",
  "Each nibble is duplicated: #f80 equals #ff8800.": "ខ្ទង់នីមួយៗត្រូវបានស្ទួន៖ #f80 ស្មើនឹង #ff8800។",
  "#RRGGBBAA (8-digit)": "#RRGGBBAA (8 ខ្ទង់)",
  "Adds an 8-bit alpha channel: 80 ≈ 50.2%, ff = 100%, 00 = 0%.": "បន្ថែមឆានែលអាល់ហ្វា 8 ប៊ីត៖ 80 ≈ 50.2%, ff = 100%, 00 = 0%។",
  "Legacy syntax": "វាក្យសម្ព័ន្ធចាស់",
  "Comma-separated integers 0..255 or percentages; alpha uses rgba().": "ចំនួនគត់ 0..255 ឬភាគរយ ញែកដោយសញ្ញាក្បៀស។ អាល់ហ្វាប្រើ rgba()។",
  "Modern CSS Color 4 syntax": "វាក្យសម្ព័ន្ធ CSS Color 4 ទំនើប",
  "Space-separated channels with optional `/ alpha`; rgb() and rgba() are aliases.":
    "ឆានែលញែកដោយចន្លោះ ជាមួយ `/ alpha` ជាជម្រើស។ rgb() និង rgba() ជាឈ្មោះដូចគ្នា។",
  "Linear sRGB": "sRGB លីនេអ៊ែរ",
  "Removes sRGB transfer curve for physically accurate light blending.": "ដកខ្សែកោងផ្ទេររបស់ sRGB ចេញ ដើម្បីលាយពន្លឺឲ្យត្រឹមត្រូវតាមរូបវិទ្យា។",
  "Hue angle": "មុំលាំពណ៌",
  "0° Red, 120° Green, 240° Blue; accepts deg, rad, grad, or turn.": "0° ក្រហម, 120° បៃតង, 240° ខៀវ។ ទទួលយក deg, rad, grad ឬ turn។",
  "Lightness caveat": "ចំណាំអំពីភាពភ្លឺ",
  "HSL lightness is geometric, not perceptual: yellow (L=50%) looks much brighter than blue (L=50%).":
    "ភាពភ្លឺរបស់ HSL ជាធរណីមាត្រ មិនមែនតាមការយល់ឃើញទេ៖ ពណ៌លឿង (L=50%) មើលទៅភ្លឺជាងពណ៌ខៀវ (L=50%) ច្រើន។",
  "Alpha syntax": "វាក្យសម្ព័ន្ធអាល់ហ្វា",
  "Modern CSS uses slash alpha: hsl(210 100% 56% / 0.8).": "CSS ទំនើបប្រើអាល់ហ្វាបន្ទាប់ពីសញ្ញាឆូត៖ hsl(210 100% 56% / 0.8)។",
  "Value (V / B)": "តម្លៃ (V / B)",
  "Maximum of R, G, B (0% = black, 100% = full intensity or white depending on S).":
    "តម្លៃធំបំផុតនៃ R, G, B (0% = ខ្មៅ, 100% = កម្លាំងពេញ ឬស អាស្រ័យលើ S)។",
  "Difference from HSL": "ភាពខុសគ្នាពី HSL",
  "In HSV, pure saturated red has V=100%, S=100%; in HSL, pure red has L=50%, S=100%.":
    "ក្នុង HSV ពណ៌ក្រហមសុទ្ធមាន V=100%, S=100%។ ក្នុង HSL ពណ៌ក្រហមសុទ្ធមាន L=50%, S=100%។",
  "CSS note": "ចំណាំអំពី CSS",
  "HSV is not a native CSS function; convert to hex, rgb(), hsl(), or hwb() for stylesheets.":
    "HSV មិនមែនជាអនុគមន៍ CSS ដើមទេ។ សូមបម្លែងទៅជា hex, rgb(), hsl() ឬ hwb() សម្រាប់ឯកសារស្ទីល។",
  "Naive device CMYK": "CMYK ឧបករណ៍បែបសាមញ្ញ",
  "K = 1 - max(R, G, B); mathematical conversion without an ICC print profile is approximate.":
    "K = 1 - max(R, G, B)។ ការបម្លែងតាមគណិតវិទ្យាដោយគ្មានប្រវត្តិរូបបោះពុម្ព ICC គឺប្រហាក់ប្រហែល។",
  "Total ink coverage (TAC)": "ការគ្របដណ្តប់ទឹកថ្នាំសរុប (TAC)",
  "Offset printing typically caps C+M+Y+K at 280%-320% to prevent smudging.":
    "ការបោះពុម្ពអុហ្វសិតជាធម្មតាកំណត់ C+M+Y+K ត្រឹម 280%-320% ដើម្បីការពារកុំឲ្យប្រឡាក់។",
  "Rich black": "ខ្មៅជ្រៅ",
  "Print often uses e.g. C=40% M=30% Y=30% K=100% instead of K=100% alone for deep blacks.":
    "ការបោះពុម្ពច្រើនប្រើឧទាហរណ៍ C=40% M=30% Y=30% K=100% ជំនួស K=100% តែមួយ ដើម្បីបានពណ៌ខ្មៅជ្រៅ។",
  Axes: "អ័ក្ស",
  "L* runs 0 (black) to 100 (white); a* negative = green, positive = red; b* negative = blue, positive = yellow.":
    "L* ចាប់ពី 0 (ខ្មៅ) ដល់ 100 (ស)។ a* អវិជ្ជមាន = បៃតង វិជ្ជមាន = ក្រហម។ b* អវិជ្ជមាន = ខៀវ វិជ្ជមាន = លឿង។",
  "White points (D50 vs D65)": "ចំណុចស (D50 ធៀប D65)",
  "CSS lab() specifies D50 (PCS); sRGB and many engineering tools use D65. Always state the white point.":
    "lab() របស់ CSS កំណត់ D50 (PCS)។ sRGB និងឧបករណ៍វិស្វកម្មជាច្រើនប្រើ D65។ សូមបញ្ជាក់ចំណុចសជានិច្ច។",
  "Delta E": "Delta E",
  "Euclidean distance in Lab is CIE76; CIEDE2000 corrects perceptual non-uniformities.":
    "ចម្ងាយអឺគ្លីដក្នុង Lab គឺ CIE76។ CIEDE2000 កែភាពមិនស្មើគ្នាតាមការយល់ឃើញ។",
  "Polar coordinates": "កូអរដោនេប៉ូល",
  "C = sqrt(a² + b²), H = atan2(b, a) in degrees.": "C = sqrt(a² + b²), H = atan2(b, a) គិតជាដឺក្រេ។",
  "Blue hue shift": "ការប្តូរលាំពណ៌ខៀវ",
  "CIE LCH has a known purple shift when interpolating saturated blues; OKLCH fixes this.":
    "CIE LCH មានការរេទៅរកពណ៌ស្វាយជាក់ស្តែងពេលបញ្ចូលតម្លៃពណ៌ខៀវស្រស់។ OKLCH កែបញ្ហានេះ។",
  Coordinates: "កូអរដោនេ",
  "L in 0..1 (or 0%..100%), a and b roughly -0.4..+0.4.": "L ក្នុង 0..1 (ឬ 0%..100%) ហើយ a និង b ប្រហែល -0.4..+0.4។",
  "Gradient quality": "គុណភាពជម្រាលពណ៌",
  "Mixing complementary colours in OKLab avoids muddy dark dips and blue-to-purple shifts.":
    "ការលាយពណ៌បំពេញគ្នាក្នុង OKLab ជៀសវាងចំណុចងងឹតស្រអាប់ និងការរេពីខៀវទៅស្វាយ។",
  "Predictable lightness": "ភាពភ្លឺដែលអាចទាយបាន",
  "Two colours with the same OKLCH L share similar perceived brightness and WCAG contrast.":
    "ពណ៌ពីរដែលមាន L របស់ OKLCH ដូចគ្នា មានកម្រិតភ្លឺដែលមើលឃើញ និងកម្រិតផ្ទុយ WCAG ស្រដៀងគ្នា។",
  "Gamut mapping": "ការគូសផែនទីជួរពណ៌",
  "CSS Color 4 maps out-of-gamut colours by reducing OKLCH chroma C while holding L and H steady.":
    "CSS Color 4 គូសផែនទីពណ៌ក្រៅជួរដោយបន្ថយក្រូម៉ា C របស់ OKLCH ហើយរក្សា L និង H ឲ្យនឹង។",
  Syntax: "វាក្យសម្ព័ន្ធ",
  "Space-separated hue angle, whiteness %, blackness %.": "មុំលាំពណ៌ ភាគរយភាពស និងភាគរយភាពខ្មៅ ញែកដោយចន្លោះ។",
  Normalization: "ការធ្វើឲ្យប្រក្រតី",
  "When W + B >= 100%, the result is achromatic grey proportional to W / (W + B).":
    "ពេល W + B >= 100% លទ្ធផលជាពណ៌ប្រផេះគ្មានក្រូម៉ា សមាមាត្រនឹង W / (W + B)។",
  "CSS syntax": "វាក្យសម្ព័ន្ធ CSS",
  "Uses color(display-p3 r g b) with 0..1 channels.": "ប្រើ color(display-p3 r g b) ដោយឆានែល 0..1។",
  Fallback: "ជម្រើសបម្រុង",
  "Provide an sRGB fallback or rely on CSS Color 4 gamut mapping for sRGB-only displays.":
    "ផ្តល់ពណ៌ sRGB ជាជម្រើសបម្រុង ឬពឹងលើការគូសផែនទីជួរពណ៌របស់ CSS Color 4 សម្រាប់អេក្រង់ sRGB តែប៉ុណ្ណោះ។",
  "Gamut clipping": "ការកាត់ជួរពណ៌",
  "Clamping R, G, B to [0, 1] is fast but shifts hue and lightness on vivid colours.":
    "ការកំណត់ R, G, B ក្នុង [0, 1] លឿន ប៉ុន្តែប្តូរលាំពណ៌ និងភាពភ្លឺលើពណ៌ស្រស់។",
  "CSS Color 4 gamut mapping": "ការគូសផែនទីជួរពណ៌ CSS Color 4",
  "Binary-searches OKLCH chroma downward until the colour fits inside the target gamut within ΔE OK < 0.02.":
    "ស្វែងរកគោលពីរលើក្រូម៉ា OKLCH ចុះក្រោម រហូតដល់ពណ៌ចូលក្នុងជួរគោលដៅ ក្នុង ΔE OK < 0.02។",
  "Warm light (1800K - 3200K)": "ពន្លឺក្តៅ (1800K - 3200K)",
  "Candlelight and incandescent bulbs emit orange-yellow spectra.": "ពន្លឺទៀន និងអំពូលភ្លើងបញ្ចេញវិសាលគមទឹកក្រូចលឿង។",
  "Neutral daylight (5000K - 6500K)": "ពន្លឺថ្ងៃអព្យាក្រឹត (5000K - 6500K)",
  "D50 (5003K) is standard for print; D65 (6504K) is standard for sRGB/video.":
    "D50 (5003K) ជាស្តង់ដារសម្រាប់បោះពុម្ព។ D65 (6504K) ជាស្តង់ដារសម្រាប់ sRGB/វីដេអូ។",
  "Cool sky (7500K - 12000K+)": "មេឃត្រជាក់ (7500K - 12000K+)",
  "Shade and clear blue sky shift toward blue.": "ម្លប់ និងមេឃថ្លាពណ៌ខៀវ រេទៅរកពណ៌ខៀវ។",
  "Complementary (180°)": "ពណ៌បំពេញគ្នា (180°)",
  "Maximum hue contrast; pair one dominant and one accent colour.": "កម្រិតផ្ទុយលាំពណ៌ខ្ពស់បំផុត។ ផ្គូផ្គងពណ៌គ្រប់គ្រងមួយ និងពណ៌សង្កត់ធ្ងន់មួយ។",
  "Analogous (±30°)": "ពណ៌ជិតគ្នា (±30°)",
  "Cohesive, low-tension palettes suited to surfaces and gradients.": "ក្រុមពណ៌ចុះសម្រុង តានតឹងទាប ស័ក្តិសមសម្រាប់ផ្ទៃ និងជម្រាលពណ៌។",
  "Triadic (120°) & Split-Complementary (150°/210°)": "ពណ៌បីស្មើ (120°) និងបំពេញគ្នាបំបែក (150°/210°)",
  "Balanced vibrancy with easier contrast control than direct complements.": "ភាពរស់រវើកមានតុល្យភាព ហើយគ្រប់គ្រងកម្រិតផ្ទុយបានងាយជាងពណ៌បំពេញគ្នាផ្ទាល់។",
  "Gamma sRGB": "ហ្គាម៉ា sRGB",
  "Fast but produces darkened midtones between saturated complements.": "លឿន ប៉ុន្តែធ្វើឲ្យកម្រិតពណ៌កណ្តាលងងឹតនៅចន្លោះពណ៌បំពេញគ្នាស្រស់។",
  "Physically averages light intensities without gamma darkening.": "គណនាមធ្យមកម្លាំងពន្លឺតាមរូបវិទ្យា ដោយគ្មានការងងឹតពីហ្គាម៉ា។",
  "Perceptually smooth transitions; OKLCH keeps chroma high along hue arcs.": "ការផ្លាស់ប្តូររលូនតាមការយល់ឃើញ។ OKLCH រក្សាក្រូម៉ាខ្ពស់តាមធ្នូលាំពណ៌។",
  "Angle convention": "ទម្រង់មុំ",
  "0deg points up (to top); 90deg points right (to right); angles increase clockwise.":
    "0deg ចង្អុលឡើងលើ (to top)។ 90deg ចង្អុលទៅស្តាំ (to right)។ មុំកើនតាមទិសទ្រនិចនាឡិកា។",
  "Interpolation space": "លំហបញ្ចូលតម្លៃ",
  "Add `in oklab` or `in oklch` inside linear-gradient() to avoid grey dead zones.":
    "បន្ថែម `in oklab` ឬ `in oklch` ក្នុង linear-gradient() ដើម្បីជៀសវាងតំបន់ប្រផេះស្លាប់។",
  "Transparent stops": "ចំណុចពណ៌ថ្លា",
  "Fade to `rgb(r g b / 0)` matching the solid colour rather than `transparent` (black alpha 0).":
    "រសាត់ទៅ `rgb(r g b / 0)` ដែលត្រូវនឹងពណ៌ពេញ ជាជាង `transparent` (ខ្មៅអាល់ហ្វា 0)។",
  "color()": "color()",
  "Specifies predefined RGB/XYZ spaces: srgb, srgb-linear, display-p3, a98-rgb, prophoto-rgb, rec2020, xyz-d50, xyz-d65.":
    "កំណត់លំហ RGB/XYZ ដែលមានស្រាប់៖ srgb, srgb-linear, display-p3, a98-rgb, prophoto-rgb, rec2020, xyz-d50, xyz-d65។",
  "color-mix()": "color-mix()",
  "Mixes two colours in a chosen interpolation space at CSS resolution time.": "លាយពណ៌ពីរក្នុងលំហបញ្ចូលតម្លៃដែលបានជ្រើស ពេល CSS គណនា។",
  "Relative color syntax": "វាក្យសម្ព័ន្ធពណ៌ទាក់ទង",
  "Derives channels from an origin colour, e.g. oklch(from var(--brand) calc(l + 0.1) c h).":
    "បង្កើតឆានែលពីពណ៌ដើម ឧទាហរណ៍ oklch(from var(--brand) calc(l + 0.1) c h)។",
  "Darkening modes": "របៀបធ្វើឲ្យងងឹត",
  "multiply (Cb * Cs), darken (min), color-burn.": "multiply (Cb * Cs), darken (តូចបំផុត), color-burn។",
  "Lightening modes": "របៀបធ្វើឲ្យភ្លឺ",
  "screen (Cb + Cs - Cb*Cs), lighten (max), color-dodge.": "screen (Cb + Cs - Cb*Cs), lighten (ធំបំផុត), color-dodge។",
  "Contrast & component modes": "របៀបកម្រិតផ្ទុយ និងសមាសភាគ",
  "overlay, hard-light, soft-light, difference, exclusion, hue, saturation, color, luminosity.":
    "overlay, hard-light, soft-light, difference, exclusion, hue, saturation, color, luminosity។",
  "Order matters": "លំដាប់សំខាន់",
  "Filters apply sequentially left-to-right; intermediate values clamp to [0, 1] in sRGB.":
    "តម្រងអនុវត្តតាមលំដាប់ពីឆ្វេងទៅស្តាំ។ តម្លៃកម្រិតកណ្តាលត្រូវបានកំណត់ក្នុង [0, 1] ក្នុង sRGB។",
  "Colorizing black icons": "ការដាក់ពណ៌រូបតំណាងពណ៌ខ្មៅ",
  "Start with brightness(0) saturate(100%) then invert/sepia/saturate/hue-rotate to approximate a target HEX.":
    "ចាប់ផ្តើមពី brightness(0) saturate(100%) រួចប្រើ invert/sepia/saturate/hue-rotate ដើម្បីប៉ាន់ស្មានពណ៌ HEX គោលដៅ។",
  "Never rely on colour alone": "កុំពឹងលើពណ៌តែមួយ",
  "Pair status colours with icons, labels, or patterns (WCAG SC 1.4.1).": "ផ្គូផ្គងពណ៌ស្ថានភាពជាមួយរូបតំណាង ស្លាក ឬលំនាំ (WCAG SC 1.4.1)។",
  "Text contrast": "កម្រិតផ្ទុយអត្ថបទ",
  "4.5:1 for normal text (AA), 3:1 for large text (AA), 7:1 for enhanced (AAA).":
    "4.5:1 សម្រាប់អត្ថបទធម្មតា (AA), 3:1 សម្រាប់អត្ថបទធំ (AA), 7:1 សម្រាប់កម្រិតខ្ពស់ (AAA)។",
  "UI components": "សមាសភាគចំណុចប្រទាក់",
  "Borders, icons, and focus rings need at least 3:1 against adjacent colours (SC 1.4.11).":
    "ស៊ុម រូបតំណាង និងរង្វង់ផ្តោតត្រូវការយ៉ាងតិច 3:1 ធៀបនឹងពណ៌ជិតខាង (SC 1.4.11)។",
  "Relative luminance": "ពន្លឺធៀប",
  "L = 0.2126*R + 0.7152*G + 0.0722*B where channels are linearized with threshold 0.03928 / 0.04045.":
    "L = 0.2126*R + 0.7152*G + 0.0722*B ដែលឆានែលត្រូវបានធ្វើឲ្យលីនេអ៊ែរដោយកម្រិត 0.03928 / 0.04045។",
  "Contrast ratio": "សមាមាត្រកម្រិតផ្ទុយ",
  "(L1 + 0.05) / (L2 + 0.05) where L1 >= L2; black on white is exactly 21:1.":
    "(L1 + 0.05) / (L2 + 0.05) ដែល L1 >= L2។ ខ្មៅលើពណ៌សគឺ 21:1 ពិតប្រាកដ។",
  Thresholds: "កម្រិតកំណត់",
  "AA normal >= 4.5, AA large >= 3.0, AAA normal >= 7.0, AAA large >= 4.5, UI >= 3.0.":
    "AA ធម្មតា >= 4.5, AA ធំ >= 3.0, AAA ធម្មតា >= 7.0, AAA ធំ >= 4.5, UI >= 3.0។",
  "Polarity awareness": "ការយល់ដឹងអំពីប៉ូល",
  "Positive Lc = dark text on light background; negative Lc = light text on dark background.":
    "Lc វិជ្ជមាន = អត្ថបទងងឹតលើផ្ទៃខាងក្រោយភ្លឺ។ Lc អវិជ្ជមាន = អត្ថបទភ្លឺលើផ្ទៃខាងក្រោយងងឹត។",
  "Guidance bands": "ចន្លោះណែនាំ",
  "|Lc| >= 90 preferred body, >= 75 minimum body, >= 60 large/content, >= 45 headlines.":
    "|Lc| >= 90 ល្អបំផុតសម្រាប់អត្ថបទខ្លឹមសារ, >= 75 អប្បបរមាសម្រាប់អត្ថបទខ្លឹមសារ, >= 60 អត្ថបទធំ/មាតិកា, >= 45 ចំណងជើង។",
  Status: "ស្ថានភាព",
  "Experimental candidate algorithm; not yet a normative W3C standard.": "ក្បួនដោះស្រាយសាកល្បងជាបេក្ខភាព មិនទាន់ជាស្តង់ដារ W3C ផ្លូវការនៅឡើយ។",
  "Red-green (Protan / Deutan)": "ក្រហម-បៃតង (Protan / Deutan)",
  "Most common CVD (~8% of males, ~0.5% of females); avoid red/green-only status indicators.":
    "ភាពខ្វះការមើលពណ៌ដែលជួបញឹកញាប់បំផុត (ប្រហែល 8% នៃបុរស ~0.5% នៃស្ត្រី)។ ជៀសវាងសូចនាករស្ថានភាពដែលប្រើតែក្រហម/បៃតង។",
  "Blue-yellow (Tritan)": "ខៀវ-លឿង (Tritan)",
  "Rare S-cone deficiency; confuses blue with green and yellow with violet.":
    "ការខ្វះកោសិកា S-cone ដែលកម្របានជួប ច្រឡំពណ៌ខៀវជាមួយបៃតង និងពណ៌លឿងជាមួយពណ៌ស្វាយ។",
  "Simulation disclaimer": "ការបដិសេធអំពីការក្លែងធ្វើ",
  "Matrices (Machado 2009 / Viénot 1999) approximate appearance and are not medical diagnostics.":
    "ម៉ាទ្រីស (Machado 2009 / Viénot 1999) ប៉ាន់ស្មានរូបរាង ហើយមិនមែនជាការធ្វើរោគវិនិច្ឆ័យវេជ្ជសាស្ត្រទេ។",
  Blue: "ខៀវ",
  "Often used for trust, links, and primary actions in enterprise UI.": "ច្រើនប្រើសម្រាប់ទំនុកចិត្ត តំណភ្ជាប់ និងសកម្មភាពចម្បងក្នុងចំណុចប្រទាក់សហគ្រាស។",
  "Green / Amber / Red": "បៃតង / លឿងទុំ / ក្រហម",
  "Widely mapped to success, warning, and destructive/error states in software (note: stock markets invert red/green in East Asia).":
    "ប្រើយ៉ាងទូលំទូលាយសម្រាប់ស្ថានភាពជោគជ័យ ការព្រមាន និងការបំផ្លាញ/កំហុសក្នុងកម្មវិធី (ចំណាំ៖ ទីផ្សារភាគហ៊ុនក្នុងអាស៊ីបូព៌ាប្តូរក្រហម/បៃតងផ្ទុយគ្នា)។",
  "Cultural context": "បរិបទវប្បធម៌",
  "Meanings vary across regions; always verify with target audiences and pair with clear text.":
    "អត្ថន័យប្រែប្រួលតាមតំបន់។ សូមផ្ទៀងផ្ទាត់ជាមួយទស្សនិកជនគោលដៅជានិច្ច ហើយភ្ជាប់ជាមួយអត្ថបទច្បាស់លាស់។",
  "Primitive tokens": "តូខឹនមូលដ្ឋាន",
  "Raw scales such as blue-500 or neutral-100 independent of UI role.": "មាត្រដ្ឋានដើមដូចជា blue-500 ឬ neutral-100 ដែលមិនអាស្រ័យលើតួនាទី UI។",
  "Semantic tokens": "តូខឹនតាមអត្ថន័យ",
  "Role-based aliases (surface, text-primary, border-subtle, action-primary) that swap cleanly between light and dark themes.":
    "ឈ្មោះក្លែងតាមតួនាទី (surface, text-primary, border-subtle, action-primary) ដែលប្តូររវាងរចនាប័ទ្មភ្លឺ និងងងឹតបានរលូន។",
  "Component tokens": "តូខឹនសមាសភាគ",
  "Optional overrides scoped to specific widgets (e.g. button-bg-hover).": "ការជំនួសជាជម្រើសសម្រាប់សមាសភាគជាក់លាក់ (ឧទាហរណ៍ button-bg-hover)។",
  "Avoid pure black backgrounds": "ជៀសវាងផ្ទៃខាងក្រោយខ្មៅសុទ្ធ",
  "Near-black surfaces (#0f172a / #121212) reduce halation for bright text.":
    "ផ្ទៃជិតខ្មៅ (#0f172a / #121212) កាត់បន្ថយពន្លឺរីករាលដាលសម្រាប់អត្ថបទភ្លឺ។",
  "Elevation via lightness": "កម្ពស់តាមរយៈភាពភ្លឺ",
  "In dark mode, higher surfaces become slightly lighter rather than relying on drop shadows.":
    "ក្នុងរបៀបងងឹត ផ្ទៃខ្ពស់ៗកាន់តែភ្លឺបន្តិច ជាជាងពឹងលើស្រមោល។",
  "Desaturate vivid accents": "បន្ថយភាពស្រស់នៃពណ៌សង្កត់ធ្ងន់",
  "High-chroma colours vibrate against dark surfaces; lift lightness and lower chroma slightly.":
    "ពណ៌ក្រូម៉ាខ្ពស់ញ័រភ្នែកលើផ្ទៃងងឹត។ សូមបង្កើនភាពភ្លឺ និងបន្ថយក្រូម៉ាបន្តិច។",
  "ICC profiles": "ប្រវត្តិរូប ICC",
  "Map device RGB/CMYK values to a Profile Connection Space (XYZ or Lab D50).":
    "គូសផែនទីតម្លៃ RGB/CMYK របស់ឧបករណ៍ទៅលំហតភ្ជាប់ប្រវត្តិរូប (XYZ ឬ Lab D50)។",
  "Rendering intents": "គោលបំណងបង្ហាញ",
  "Perceptual, Relative Colorimetric, Saturation, and Absolute Colorimetric control out-of-gamut mapping.":
    "Perceptual, Relative Colorimetric, Saturation និង Absolute Colorimetric គ្រប់គ្រងការគូសផែនទីពណ៌ក្រៅជួរ។",
  "Web reality": "ការពិតលើគេហទំព័រ",
  "Untagged images are treated as sRGB; wide-gamut CSS uses Display P3 / OKLCH with automatic mapping.":
    "រូបភាពគ្មានស្លាកត្រូវចាត់ទុកជា sRGB។ CSS ជួរទូលាយប្រើ Display P3 / OKLCH ជាមួយការគូសផែនទីស្វ័យប្រវត្តិ។",
  "60-30-10 hierarchy": "ឋានានុក្រម 60-30-10",
  "Use ~60% neutral surfaces, ~30% secondary/supporting surfaces, and ~10% brand/accent colour.":
    "ប្រើផ្ទៃអព្យាក្រឹតប្រហែល 60% ផ្ទៃបន្ទាប់/គាំទ្រប្រហែល 30% និងពណ៌ម៉ាក/សង្កត់ធ្ងន់ប្រហែល 10%។",
  "Test in greyscale": "សាកល្បងក្នុងពណ៌ប្រផេះ",
  "If hierarchy collapses in greyscale, increase lightness contrast rather than relying on hue.":
    "ប្រសិនបើឋានានុក្រមបាត់បង់ក្នុងពណ៌ប្រផេះ សូមបង្កើនកម្រិតផ្ទុយភាពភ្លឺ ជាជាងពឹងលើលាំពណ៌។",
  "Verify states": "ផ្ទៀងផ្ទាត់ស្ថានភាព",
  "Check hover, active, disabled, and focus-ring contrast in both light and dark themes.":
    "ពិនិត្យកម្រិតផ្ទុយនៃ hover, active, disabled និងរង្វង់ផ្តោត ក្នុងទាំងរចនាប័ទ្មភ្លឺ និងងងឹត។",
  "Simulation only, not a medical diagnosis.": "ការក្លែងធ្វើប៉ុណ្ណោះ មិនមែនជាការធ្វើរោគវិនិច្ឆ័យវេជ្ជសាស្ត្រទេ។",
  "Simulation only, not a medical diagnosis. Individual colour vision varies.":
    "ការក្លែងធ្វើប៉ុណ្ណោះ មិនមែនជាការធ្វើរោគវិនិច្ឆ័យវេជ្ជសាស្ត្រទេ។ ការមើលពណ៌របស់មនុស្សម្នាក់ៗខុសគ្នា។",
  "The same seed, style and count always give the same colours.": "គ្រាប់ពូជ ស្ទីល និងចំនួនដូចគ្នា តែងផ្តល់ពណ៌ដូចគ្នា។",
  "normal text": "អត្ថបទធម្មតា",
  "OKLab opposite": "ពណ៌ផ្ទុយក្នុង OKLab",
  "RGB inverse": "ពណ៌បញ្ច្រាស RGB",
  "hue opposite": "ពណ៌ផ្ទុយតាមលាំពណ៌",
  "linear mix": "ការលាយលីនេអ៊ែរ",
  "sRGB mix": "ការលាយ sRGB",
  complement: "ពណ៌បំពេញ",
};

/** RAL Classic descriptive names (the code, e.g. RAL 3020, stays). */
export const PALETTE_NAMES_KH: Record<string, string> = {
  Vermilion: "ក្រហមក្រូច",
  "Bluish Green": "បៃតងចាប់ខៀវ",
  "Reddish Purple": "ស្វាយចាប់ក្រហម",
  "Sky Blue": "ខៀវមេឃ",
  Sand: "ពណ៌ខ្សាច់",
  Rose: "ផ្កាកុលាប",
  Wine: "ពណ៌ស្រាទំពាំងបាយជូរ",
  Olive: "បៃតងអូលីវ",
  "Green beige": "បេសបៃតង",
  "Signal yellow": "លឿងសញ្ញា",
  "Light ivory": "ភ្លុកស្រាល",
  "Rape yellow": "លឿងផ្កាល្ងែង",
  "Traffic yellow": "លឿងចរាចរណ៍",
  "Yellow orange": "ទឹកក្រូចលឿង",
  "Pure orange": "ទឹកក្រូចសុទ្ធ",
  "Traffic orange": "ទឹកក្រូចចរាចរណ៍",
  "Flame red": "ក្រហមអណ្តាតភ្លើង",
  "Ruby red": "ក្រហមត្បូងទទឹម",
  "Traffic red": "ក្រហមចរាចរណ៍",
  "Blue lilac": "ស្វាយលីឡាក់ខៀវ",
  "Signal violet": "ស្វាយសញ្ញា",
  "Ultramarine blue": "ខៀវអ៊ុលត្រាម៉ារីន",
  "Signal blue": "ខៀវសញ្ញា",
  "Gentian blue": "ខៀវជង់ស្យាន",
  "Sky blue": "ខៀវមេឃ",
  "Traffic blue": "ខៀវចរាចរណ៍",
  "Leaf green": "បៃតងស្លឹកឈើ",
  "Moss green": "បៃតងស្មៅ",
  "Yellow green": "បៃតងលឿង",
  "Traffic green": "បៃតងចរាចរណ៍",
  "Silver grey": "ប្រផេះប្រាក់",
  "Anthracite grey": "ប្រផេះធ្យូងថ្ម",
  "Light grey": "ប្រផេះស្រាល",
  "Window grey": "ប្រផេះបង្អួច",
  "Clay brown": "ត្នោតដីឥដ្ឋ",
  "Chocolate brown": "ត្នោតសូកូឡា",
  Cream: "ក្រែម",
  "Signal white": "សសញ្ញា",
  "Jet black": "ខ្មៅយ៉ែត",
  "Pure white": "សសុទ្ធ",
  "Traffic white": "សចរាចរណ៍",
};
