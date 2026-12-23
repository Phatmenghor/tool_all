/* The 20 Engineering & Science Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/engineering-science-tools.json); this file only classifies slugs. */

export type SciGroup = "electrical" | "physics" | "chemistry";

export const SCI_GROUPS: Record<SciGroup, readonly string[]> = {
  electrical: [
    "ohms-law-electrical-power-calculator",
    "resistor-color-code-smd-decoder",
    "voltage-divider-led-resistor-calculator",
    "rc-rl-lc-filter-frequency-calculator",
    "wire-gauge-awg-voltage-drop-calculator",
    "battery-runtime-solar-sizing-calculator",
    "capacitor-series-parallel-reactance-calculator",
    "decibel-rf-link-budget-calculator",
    "transformer-turns-ratio-calculator",
    "three-phase-power-factor-correction-calculator",
  ],
  physics: [
    "physics-kinematics-projectile-calculator",
    "radioactive-half-life-decay-calculator",
    "gear-ratio-pulley-rpm-torque-calculator",
    "fluid-reynolds-pipe-flow-calculator",
    "torque-horsepower-rpm-calculator",
  ],
  chemistry: [
    "ideal-gas-law-calculator",
    "molar-mass-formula-parser",
    "chemistry-molarity-dilution-calculator",
    "ph-poh-buffer-henderson-calculator",
    "stoichiometry-limiting-reactant-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, SciGroup>(
  (Object.entries(SCI_GROUPS) as [SciGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const SCI_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function sciGroupOf(slug: string): SciGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "ohms-law-electrical-power-calculator" -> "ohmsLawElectricalPowerCalculator": the key stem used for per-tool extra guide copy (guide.sci.x.<stem>). */
export function sciExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
