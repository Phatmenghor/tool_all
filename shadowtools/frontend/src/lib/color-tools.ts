/* The 22 Color Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/color-tools.json); this file only classifies slugs. */

export type ColorGroup = "palettes" | "mixing" | "gradients" | "spaces";

export const COLOR_GROUPS: Record<ColorGroup, readonly string[]> = {
  /* Palettes, accessibility and names */
  palettes: [
    "color-harmony-generator",
    "tints-and-shades-generator",
    "color-blindness-simulator",
    "accessible-text-color-finder",
    "css-named-color-lookup",
    "brand-palette-export-generator",
    "color-contrast-matrix-checker",
  ],
  /* Mixing and adjusting a colour */
  mixing: [
    "color-mixer-blender",
    "color-inverter-complement",
    "color-brightness-saturation-adjuster",
    "color-temperature-kelvin-converter",
    "alpha-rgba-to-hex-flattener",
  ],
  /* Gradients and swatches */
  gradients: [
    "css-gradient-generator",
    "gradient-midpoint-steps-generator",
    "css-mesh-gradient-generator",
    "color-swatch-card-generator",
    "color-picker-inspector",
  ],
  /* Colour spaces and print */
  spaces: [
    "oklch-oklab-color-converter",
    "lab-lch-color-converter",
    "hsv-hsb-color-converter",
    "cmyk-ink-coverage-calculator",
    "color-difference-delta-e-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, ColorGroup>(
  (Object.entries(COLOR_GROUPS) as [ColorGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const COLOR_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function colorGroupOf(slug: string): ColorGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "color-harmony-generator" -> "colorHarmonyGenerator": the key stem used for per-tool extra guide copy (guide.color.x.<stem>). */
export function colorExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
