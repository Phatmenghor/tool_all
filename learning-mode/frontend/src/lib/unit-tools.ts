/* The 28 Unit Conversion Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/unit-conversion-tools.json); this file only classifies slugs. */

export type UnitGroup = "physical" | "engineering" | "digital" | "everyday";

export const UNIT_GROUPS: Record<UnitGroup, readonly string[]> = {
  /* Core physical and geometric units */
  physical: [
    "length-distance-converter",
    "weight-mass-converter",
    "temperature-converter",
    "area-converter",
    "volume-capacity-converter",
    "speed-velocity-converter",
    "angle-converter",
  ],
  /* Mechanics, physics and engineering */
  engineering: [
    "pressure-converter",
    "energy-work-converter",
    "power-converter",
    "force-converter",
    "torque-converter",
    "density-converter",
    "flow-rate-converter",
    "frequency-converter",
    "fuel-economy-converter",
  ],
  /* Computing, digital and print */
  digital: ["data-storage-converter", "data-transfer-rate-converter", "css-typography-unit-converter", "resolution-dpi-ppi-converter"],
  /* Electricity, light, sound, radiation and everyday */
  everyday: [
    "electrical-unit-converter",
    "luminance-illuminance-converter",
    "sound-decibel-converter",
    "radiation-dose-converter",
    "cooking-measurement-converter",
    "clothing-shoe-size-converter",
    "paper-size-converter",
    "metric-si-prefix-converter",
  ],
};

const GROUP_BY_SLUG = new Map<string, UnitGroup>(
  (Object.entries(UNIT_GROUPS) as [UnitGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const UNIT_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function unitGroupOf(slug: string): UnitGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "length-distance-converter" -> "lengthDistanceConverter": the key stem used for per-tool extra guide copy (guide.unit.x.<stem>). */
export function unitExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
