/* Group 13: learning and references (30 tools). Each tool provides structured reference entries, search filtering and a live colour demonstration. */
import { swatches } from "../core/kit";
import { APCA_VERSION, CVD_SOURCES, apcaContrast, contrastRatio, deltaE } from "../core/metrics";
import { formatColor, hexOf, isInSrgb, parseColor, round } from "../core/space";
import { colorOpt, makeTool, readColor, textOpt, type ColorTool } from "../core/spec";

interface RefTopic {
  title: string;
  summary: string;
  standard: string;
  entries: { term: string; detail: string; example?: string }[];
  note?: string;
  status?: "approximate" | "experimental";
}

const TOPICS: Record<string, RefTopic> = {
  "color-theory-reference": {
    title: "Color Theory Reference",
    summary:
      "Additive (RGB light) vs subtractive (CMY/RYB pigment) mixing, hue/chroma/lightness attributes, and visual contrast principles.",
    standard: "CIE Colorimetry & Munsell / OKLCH perceptual models",
    entries: [
      {
        term: "Additive primaries (RGB)",
        detail: "Red, Green, and Blue light sum toward white (#ffffff) on emissive displays.",
        example: "rgb(255, 0, 0) + rgb(0, 255, 0) = #ffff00",
      },
      {
        term: "Subtractive primaries (CMY/K)",
        detail: "Cyan, Magenta, and Yellow inks absorb light; Black (K) deepens shadows and saves ink.",
        example: "cmyk(100%, 0%, 0%, 0%)",
      },
      {
        term: "Hue, Chroma, Lightness",
        detail: "Perceptual coordinates separate angle around the wheel (H), colourfulness (C), and perceived brightness (L).",
      },
      { term: "Simultaneous contrast", detail: "A colour appears lighter on a dark surround and warmer next to a cool surround." },
    ],
  },
  "color-space-reference": {
    title: "Color Space Reference",
    summary:
      "Comparison of device-dependent RGB spaces (sRGB, Display P3, Adobe RGB, Rec. 2020) and device-independent CIE/OK perceptual spaces.",
    standard: "IEC 61966-2-1, CSS Color Module Level 4",
    entries: [
      { term: "sRGB", detail: "Default web colour space with D65 white point and piecewise gamma (~2.2).", example: "#1e90ff" },
      {
        term: "Display P3",
        detail: "Wide-gamut RGB space (~25% larger than sRGB) used on modern Apple and HDR displays.",
        example: "color(display-p3 1 0.2 0.1)",
      },
      {
        term: "CIE XYZ / Lab / LCH",
        detail: "Device-independent spaces based on CIE 1931 observer; CSS Lab uses D50 white point.",
        example: "lab(58 -4 -48)",
      },
      {
        term: "OKLab / OKLCH",
        detail: "Modern perceptual space by Björn Ottosson (2020) with uniform hue linearity.",
        example: "oklch(0.65 0.18 250)",
      },
    ],
  },
  "hex-color-reference": {
    title: "HEX Color Reference",
    summary: "Hexadecimal sRGB notation (#RGB, #RGBA, #RRGGBB, #RRGGBBAA) and alpha byte mapping.",
    standard: "CSS Color Module Level 4 Section 5.2",
    entries: [
      {
        term: "#RRGGBB (6-digit)",
        detail: "Two hex digits (00..ff = 0..255) per Red, Green, Blue channel.",
        example: "#1e90ff -> rgb(30, 144, 255)",
      },
      { term: "#RGB (3-digit shorthand)", detail: "Each nibble is duplicated: #f80 equals #ff8800.", example: "#09f -> #0099ff" },
      { term: "#RRGGBBAA (8-digit)", detail: "Adds an 8-bit alpha channel: 80 ≈ 50.2%, ff = 100%, 00 = 0%.", example: "#1e90ff80" },
    ],
  },
  "rgb-and-rgba-reference": {
    title: "RGB and RGBA Reference",
    summary: "Legacy comma-separated rgb()/rgba() vs CSS Color 4 space-separated syntax with slash alpha.",
    standard: "CSS Color Module Level 4 Section 5.1",
    entries: [
      {
        term: "Legacy syntax",
        detail: "Comma-separated integers 0..255 or percentages; alpha uses rgba().",
        example: "rgba(30, 144, 255, 0.5)",
      },
      {
        term: "Modern CSS Color 4 syntax",
        detail: "Space-separated channels with optional `/ alpha`; rgb() and rgba() are aliases.",
        example: "rgb(30 144 255 / 50%)",
      },
      {
        term: "Linear sRGB",
        detail: "Removes sRGB transfer curve for physically accurate light blending.",
        example: "color(srgb-linear 0.013 0.279 1)",
      },
    ],
  },
  "hsl-and-hsla-reference": {
    title: "HSL and HSLA Reference",
    summary: "Cylindrical sRGB representation: Hue (0-360°), Saturation (0-100%), Lightness (0-100%).",
    standard: "CSS Color Module Level 4 Section 7",
    entries: [
      { term: "Hue angle", detail: "0° Red, 120° Green, 240° Blue; accepts deg, rad, grad, or turn.", example: "hsl(210deg 100% 56%)" },
      {
        term: "Lightness caveat",
        detail: "HSL lightness is geometric, not perceptual: yellow (L=50%) looks much brighter than blue (L=50%).",
      },
      { term: "Alpha syntax", detail: "Modern CSS uses slash alpha: hsl(210 100% 56% / 0.8)." },
    ],
  },
  "hsv-reference": {
    title: "HSV / HSB Reference",
    summary: "Hue, Saturation, Value (Brightness) cylindrical sRGB model widely used in desktop colour pickers.",
    standard: "Alvy Ray Smith (1978)",
    entries: [
      { term: "Value (V / B)", detail: "Maximum of R, G, B (0% = black, 100% = full intensity or white depending on S)." },
      { term: "Difference from HSL", detail: "In HSV, pure saturated red has V=100%, S=100%; in HSL, pure red has L=50%, S=100%." },
      { term: "CSS note", detail: "HSV is not a native CSS function; convert to hex, rgb(), hsl(), or hwb() for stylesheets." },
    ],
  },
  "cmyk-reference": {
    title: "CMYK Reference",
    summary: "Cyan, Magenta, Yellow, Key (Black) ink percentages for print workflows and ICC profile caveats.",
    standard: "ISO 12647 / ICC v4 / CSS Color 5 device-cmyk()",
    entries: [
      { term: "Naive device CMYK", detail: "K = 1 - max(R, G, B); mathematical conversion without an ICC print profile is approximate." },
      { term: "Total ink coverage (TAC)", detail: "Offset printing typically caps C+M+Y+K at 280%-320% to prevent smudging." },
      { term: "Rich black", detail: "Print often uses e.g. C=40% M=30% Y=30% K=100% instead of K=100% alone for deep blacks." },
    ],
    status: "approximate",
    note: "Screen-to-CMYK conversions without an ICC profile are approximate.",
  },
  "lab-color-reference": {
    title: "CIE Lab Color Reference",
    summary: "Perceptually oriented lightness (L*) and opponent axes (a* green-red, b* blue-yellow) with D50 and D65 white points.",
    standard: "CIE 1976 / CSS Color Module Level 4 Section 9",
    entries: [
      {
        term: "Axes",
        detail: "L* runs 0 (black) to 100 (white); a* negative = green, positive = red; b* negative = blue, positive = yellow.",
      },
      {
        term: "White points (D50 vs D65)",
        detail: "CSS lab() specifies D50 (PCS); sRGB and many engineering tools use D65. Always state the white point.",
      },
      { term: "Delta E", detail: "Euclidean distance in Lab is CIE76; CIEDE2000 corrects perceptual non-uniformities." },
    ],
  },
  "lch-color-reference": {
    title: "CIE LCH Color Reference",
    summary: "Polar form of CIE Lab: Lightness (L), Chroma (C), and Hue angle (H).",
    standard: "CSS Color Module Level 4 Section 9.2",
    entries: [
      { term: "Polar coordinates", detail: "C = sqrt(a² + b²), H = atan2(b, a) in degrees.", example: "lch(58 55 262)" },
      { term: "Blue hue shift", detail: "CIE LCH has a known purple shift when interpolating saturated blues; OKLCH fixes this." },
    ],
  },
  "oklab-reference": {
    title: "OKLab Reference",
    summary: "Modern perceptual colour space designed by Björn Ottosson (2020) for smooth gradients and gamut mapping.",
    standard: "Ottosson (2020) / CSS Color Module Level 4 Section 9.3",
    entries: [
      { term: "Coordinates", detail: "L in 0..1 (or 0%..100%), a and b roughly -0.4..+0.4.", example: "oklab(0.65 -0.04 -0.17)" },
      { term: "Gradient quality", detail: "Mixing complementary colours in OKLab avoids muddy dark dips and blue-to-purple shifts." },
    ],
  },
  "oklch-reference": {
    title: "OKLCH Reference",
    summary: "Polar form of OKLab: ideal for accessible design systems, predictable lightness ramps, and CSS Color 4 gamut mapping.",
    standard: "CSS Color Module Level 4 Section 9.4",
    entries: [
      { term: "Predictable lightness", detail: "Two colours with the same OKLCH L share similar perceived brightness and WCAG contrast." },
      {
        term: "Gamut mapping",
        detail: "CSS Color 4 maps out-of-gamut colours by reducing OKLCH chroma C while holding L and H steady.",
        example: "oklch(0.65 0.18 250)",
      },
    ],
  },
  "hwb-color-reference": {
    title: "HWB Color Reference",
    summary: "Hue, Whiteness, Blackness model in CSS Color 4 — intuitive tint and shade mixing.",
    standard: "CSS Color Module Level 4 Section 8",
    entries: [
      { term: "Syntax", detail: "Space-separated hue angle, whiteness %, blackness %.", example: "hwb(210 12% 0%)" },
      { term: "Normalization", detail: "When W + B >= 100%, the result is achromatic grey proportional to W / (W + B)." },
    ],
  },
  "display-p3-reference": {
    title: "Display P3 Reference",
    summary: "Wide-gamut RGB space with D65 white point, sRGB transfer curve, and DCI-P3 primaries.",
    standard: "CSS Color Module Level 4 Section 10.4",
    entries: [
      { term: "CSS syntax", detail: "Uses color(display-p3 r g b) with 0..1 channels.", example: "color(display-p3 1 0.2 0.1)" },
      { term: "Fallback", detail: "Provide an sRGB fallback or rely on CSS Color 4 gamut mapping for sRGB-only displays." },
    ],
  },
  "color-gamut-reference": {
    title: "Color Gamut Reference",
    summary: "What gamut membership means across sRGB, Display P3, Adobe RGB, Rec. 2020, and ProPhoto RGB, plus mapping vs clipping.",
    standard: "CSS Color Module Level 4 Section 13",
    entries: [
      { term: "Gamut clipping", detail: "Clamping R, G, B to [0, 1] is fast but shifts hue and lightness on vivid colours." },
      {
        term: "CSS Color 4 gamut mapping",
        detail: "Binary-searches OKLCH chroma downward until the colour fits inside the target gamut within ΔE OK < 0.02.",
      },
    ],
  },
  "color-temperature-reference": {
    title: "Color Temperature Reference",
    summary: "Kelvin scale for black-body radiation: candle (1900K), tungsten (2700K), daylight D65 (6504K), overcast sky (7500K+).",
    standard: "CIE Planckian Locus & McCamy CCT approximation",
    entries: [
      { term: "Warm light (1800K - 3200K)", detail: "Candlelight and incandescent bulbs emit orange-yellow spectra." },
      { term: "Neutral daylight (5000K - 6500K)", detail: "D50 (5003K) is standard for print; D65 (6504K) is standard for sRGB/video." },
      { term: "Cool sky (7500K - 12000K+)", detail: "Shade and clear blue sky shift toward blue." },
    ],
    status: "approximate",
    note: "sRGB black-body curves and McCamy CCT are approximations.",
  },
  "color-harmony-reference": {
    title: "Color Harmony Reference",
    summary:
      "Geometric hue relationships on HSL and perceptual OKLCH wheels: complementary, analogous, triadic, split-complementary, tetradic.",
    standard: "Color Wheel Geometry (HSL / OKLCH)",
    entries: [
      { term: "Complementary (180°)", detail: "Maximum hue contrast; pair one dominant and one accent colour." },
      { term: "Analogous (±30°)", detail: "Cohesive, low-tension palettes suited to surfaces and gradients." },
      {
        term: "Triadic (120°) & Split-Complementary (150°/210°)",
        detail: "Balanced vibrancy with easier contrast control than direct complements.",
      },
    ],
  },
  "color-mixing-reference": {
    title: "Color Mixing Reference",
    summary: "Why mixing in sRGB, linear RGB, Lab, OKLab, and OKLCH produces different midpoints.",
    standard: "CSS Color Module Level 4 Section 12",
    entries: [
      { term: "Gamma sRGB", detail: "Fast but produces darkened midtones between saturated complements." },
      { term: "Linear sRGB", detail: "Physically averages light intensities without gamma darkening." },
      { term: "OKLab / OKLCH", detail: "Perceptually smooth transitions; OKLCH keeps chroma high along hue arcs." },
    ],
  },
  "color-gradient-reference": {
    title: "Color Gradient Reference",
    summary: "Linear, radial, conic, and repeating CSS gradients, color-stop syntax, and `in oklch` interpolation.",
    standard: "CSS Images Module Level 4",
    entries: [
      { term: "Angle convention", detail: "0deg points up (to top); 90deg points right (to right); angles increase clockwise." },
      { term: "Interpolation space", detail: "Add `in oklab` or `in oklch` inside linear-gradient() to avoid grey dead zones." },
      {
        term: "Transparent stops",
        detail: "Fade to `rgb(r g b / 0)` matching the solid colour rather than `transparent` (black alpha 0).",
      },
    ],
  },
  "css-color-functions-reference": {
    title: "CSS Color Functions Reference",
    summary: "Quick reference for rgb(), hsl(), hwb(), lab(), lch(), oklab(), oklch(), color(), color-mix(), and relative colour syntax.",
    standard: "CSS Color Module Level 4 & Level 5",
    entries: [
      {
        term: "color()",
        detail: "Specifies predefined RGB/XYZ spaces: srgb, srgb-linear, display-p3, a98-rgb, prophoto-rgb, rec2020, xyz-d50, xyz-d65.",
      },
      { term: "color-mix()", detail: "Mixes two colours in a chosen interpolation space at CSS resolution time." },
      { term: "Relative color syntax", detail: "Derives channels from an origin colour, e.g. oklch(from var(--brand) calc(l + 0.1) c h)." },
    ],
    status: "experimental",
    note: "CSS Color 5 features (color-mix, relative color syntax) are evolving; check browser support.",
  },
  "css-blend-modes-reference": {
    title: "CSS Blend Modes Reference",
    summary:
      "All 16 W3C Compositing and Blending Level 1 modes: separable (multiply, screen, overlay...) and non-separable (hue, saturation, color, luminosity).",
    standard: "W3C Compositing and Blending Level 1",
    entries: [
      { term: "Darkening modes", detail: "multiply (Cb * Cs), darken (min), color-burn." },
      { term: "Lightening modes", detail: "screen (Cb + Cs - Cb*Cs), lighten (max), color-dodge." },
      {
        term: "Contrast & component modes",
        detail: "overlay, hard-light, soft-light, difference, exclusion, hue, saturation, color, luminosity.",
      },
    ],
  },
  "css-color-filter-reference": {
    title: "CSS Color Filter Reference",
    summary: "How filter: brightness(), contrast(), saturate(), sepia(), invert(), grayscale(), and hue-rotate() transform sRGB pixels.",
    standard: "CSS Filter Effects Module Level 1",
    entries: [
      { term: "Order matters", detail: "Filters apply sequentially left-to-right; intermediate values clamp to [0, 1] in sRGB." },
      {
        term: "Colorizing black icons",
        detail: "Start with brightness(0) saturate(100%) then invert/sepia/saturate/hue-rotate to approximate a target HEX.",
      },
    ],
    status: "approximate",
    note: "CSS filter recoloring is an sRGB approximation.",
  },
  "color-accessibility-reference": {
    title: "Color Accessibility Reference",
    summary: "Designing readable interfaces: contrast ratios, non-colour cues, focus indicators, and colour-vision deficiency testing.",
    standard: "WCAG 2.1 / 2.2",
    entries: [
      { term: "Never rely on colour alone", detail: "Pair status colours with icons, labels, or patterns (WCAG SC 1.4.1)." },
      { term: "Text contrast", detail: "4.5:1 for normal text (AA), 3:1 for large text (AA), 7:1 for enhanced (AAA)." },
      { term: "UI components", detail: "Borders, icons, and focus rings need at least 3:1 against adjacent colours (SC 1.4.11)." },
    ],
  },
  "wcag-color-contrast-reference": {
    title: "WCAG Color Contrast Reference",
    summary: "Exact WCAG 2.x relative luminance and contrast ratio formulas (1:1 to 21:1) with AA and AAA thresholds.",
    standard: "W3C WCAG 2.1 / 2.2",
    entries: [
      {
        term: "Relative luminance",
        detail: "L = 0.2126*R + 0.7152*G + 0.0722*B where channels are linearized with threshold 0.03928 / 0.04045.",
      },
      { term: "Contrast ratio", detail: "(L1 + 0.05) / (L2 + 0.05) where L1 >= L2; black on white is exactly 21:1." },
      { term: "Thresholds", detail: "AA normal >= 4.5, AA large >= 3.0, AAA normal >= 7.0, AAA large >= 4.5, UI >= 3.0." },
    ],
  },
  "apca-contrast-reference": {
    title: "APCA Contrast Reference",
    summary: "Accessible Perceptual Contrast Algorithm (APCA-W3 0.0.98G-4g): polarity-aware Lc metric proposed for WCAG 3.",
    standard: APCA_VERSION,
    entries: [
      { term: "Polarity awareness", detail: "Positive Lc = dark text on light background; negative Lc = light text on dark background." },
      { term: "Guidance bands", detail: "|Lc| >= 90 preferred body, >= 75 minimum body, >= 60 large/content, >= 45 headlines." },
      { term: "Status", detail: "Experimental candidate algorithm; not yet a normative W3C standard." },
    ],
    status: "experimental",
    note: `${APCA_VERSION} — experimental candidate metric.`,
  },
  "color-blindness-reference": {
    title: "Color Blindness Reference",
    summary: "Overview of protan, deutan, tritan, and achromatopsia colour-vision deficiencies and linear-sRGB simulation matrices.",
    standard: CVD_SOURCES.machado,
    entries: [
      {
        term: "Red-green (Protan / Deutan)",
        detail: "Most common CVD (~8% of males, ~0.5% of females); avoid red/green-only status indicators.",
      },
      { term: "Blue-yellow (Tritan)", detail: "Rare S-cone deficiency; confuses blue with green and yellow with violet." },
      {
        term: "Simulation disclaimer",
        detail: "Matrices (Machado 2009 / Viénot 1999) approximate appearance and are not medical diagnostics.",
      },
    ],
    status: "approximate",
    note: "Simulation matrices are visual approximations, not medical diagnoses.",
  },
  "color-psychology-reference": {
    title: "Color Psychology Reference",
    summary:
      "Common UI and cultural associations of hues — with the caveat that colour meaning is strongly culture- and context-dependent.",
    standard: "UX Design Conventions (informational)",
    entries: [
      { term: "Blue", detail: "Often used for trust, links, and primary actions in enterprise UI." },
      {
        term: "Green / Amber / Red",
        detail:
          "Widely mapped to success, warning, and destructive/error states in software (note: stock markets invert red/green in East Asia).",
      },
      { term: "Cultural context", detail: "Meanings vary across regions; always verify with target audiences and pair with clear text." },
    ],
  },
  "design-system-color-reference": {
    title: "Design System Color Reference",
    summary: "Three-tier token architecture (primitive -> semantic -> component) and 50-950 perceptual scales.",
    standard: "W3C Design Tokens Format Module",
    entries: [
      { term: "Primitive tokens", detail: "Raw scales such as blue-500 or neutral-100 independent of UI role." },
      {
        term: "Semantic tokens",
        detail:
          "Role-based aliases (surface, text-primary, border-subtle, action-primary) that swap cleanly between light and dark themes.",
      },
      { term: "Component tokens", detail: "Optional overrides scoped to specific widgets (e.g. button-bg-hover)." },
    ],
  },
  "light-and-dark-theme-reference": {
    title: "Light and Dark Theme Reference",
    summary: "Guidelines for elevation, desaturated dark-mode accents, surface contrast, and avoiding pure #000000 halation.",
    standard: "Material 3 / HIG / WCAG 2.2",
    entries: [
      { term: "Avoid pure black backgrounds", detail: "Near-black surfaces (#0f172a / #121212) reduce halation for bright text." },
      {
        term: "Elevation via lightness",
        detail: "In dark mode, higher surfaces become slightly lighter rather than relying on drop shadows.",
      },
      {
        term: "Desaturate vivid accents",
        detail: "High-chroma colours vibrate against dark surfaces; lift lightness and lower chroma slightly.",
      },
    ],
  },
  "color-management-reference": {
    title: "Color Management Reference",
    summary: "ICC profiles, white-point chromatic adaptation (Bradford), rendering intents, and browser sRGB vs wide-gamut handling.",
    standard: "ICC.1:2022 / CSS Color 4",
    entries: [
      { term: "ICC profiles", detail: "Map device RGB/CMYK values to a Profile Connection Space (XYZ or Lab D50)." },
      {
        term: "Rendering intents",
        detail: "Perceptual, Relative Colorimetric, Saturation, and Absolute Colorimetric control out-of-gamut mapping.",
      },
      {
        term: "Web reality",
        detail: "Untagged images are treated as sRGB; wide-gamut CSS uses Display P3 / OKLCH with automatic mapping.",
      },
    ],
  },
  "color-design-best-practices": {
    title: "Color Design Best Practices",
    summary: "Practical checklist: 60-30-10 balance, accessible defaults, semantic naming, and testing in greyscale and dark mode.",
    standard: "UI Engineering Checklist",
    entries: [
      {
        term: "60-30-10 hierarchy",
        detail: "Use ~60% neutral surfaces, ~30% secondary/supporting surfaces, and ~10% brand/accent colour.",
      },
      { term: "Test in greyscale", detail: "If hierarchy collapses in greyscale, increase lightness contrast rather than relying on hue." },
      { term: "Verify states", detail: "Check hover, active, disabled, and focus-ring contrast in both light and dark themes." },
    ],
  },
};

function makeRefTool(topic: RefTopic): ColorTool {
  return makeTool(
    [textOpt("search", ""), colorOpt("sampleColor", "#1e90ff", false)],
    (o) => {
      const q = (o.str("search", "") ?? "").trim().toLowerCase();
      const entries = topic.entries.filter((e) => !q || e.term.toLowerCase().includes(q) || e.detail.toLowerCase().includes(q));
      const sample = readColor(o, "sampleColor", "sampleColor", "#1e90ff");
      const white = parseColor("#ffffff");
      return {
        title: topic.title,
        summary: topic.summary,
        standard: topic.standard,
        ...(topic.note ? { note: topic.note } : {}),
        entries,
        liveExample: {
          hex: hexOf(sample),
          rgb: formatColor(sample, "rgb").text,
          hsl: formatColor(sample, "hsl").text,
          oklch: formatColor(sample, "oklch").text,
          inSrgb: isInSrgb(sample),
          wcagContrastOnWhite: round(contrastRatio(sample, white), 2),
          apcaLcOnWhite: round(apcaContrast(sample, white), 1),
          deltaE2000ToWhite: round(deltaE(sample, white, "ciede2000"), 2),
        },
        swatches: swatches([sample], [hexOf(sample)]),
      };
    },
    [
      { search: "", sampleColor: "#1e90ff" },
      { search: "sRGB", sampleColor: "#10b981" },
    ],
    topic.status ? { status: topic.status, statusNote: topic.note ?? topic.standard } : {},
  );
}

export const referenceTools: Record<string, ColorTool> = Object.fromEntries(
  Object.entries(TOPICS).map(([slug, topic]) => [slug, makeRefTool(topic)]),
);
