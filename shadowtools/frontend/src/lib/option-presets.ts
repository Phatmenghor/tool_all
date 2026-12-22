/* Quick-pick values offered under number fields, by field name. A tool can override these with `presets` on the field.
 * Only values inside the field's own min / max are shown. */
import type { OptionField } from "@/features/catalogs/catalogs.model";

export interface Preset {
  value: number;
  label?: string;
}

const list = (...values: number[]): Preset[] => values.map((value) => ({ value }));

export const COMMON_PRESETS: Record<string, Preset[]> = {
  length: list(8, 12, 16, 24, 32, 64),
  count: list(1, 5, 10, 20, 50),
  digits: list(4, 6, 8),
  quality: list(50, 75, 85, 95),
  width: list(320, 640, 1280, 1920),
  height: list(240, 480, 720, 1080),
  scale: list(1, 2, 3, 4),
  angle: list(90, 180, 270),
  border: list(0, 2, 4, 8),
  opacity: list(25, 50, 75, 100),
  font_size: list(12, 16, 24, 36, 48),
  fontSize: list(10, 12, 16, 24, 36),
  speed: list(0.5, 1, 1.5, 2),
  fps: list(8, 12, 15, 20, 30),
  duration: list(2, 3, 5, 10, 15, 30),
  transition_s: list(0.3, 0.5, 1, 1.5, 2),
  anim_s: list(0.3, 0.5, 1, 1.5, 2),
  years: list(5, 10, 15, 30),
  term: list(12, 24, 36, 60),
  margin: list(0, 12, 24, 48),
  target_mb: list(1, 2, 5, 10),
  discountPercent: list(5, 10, 20, 50),
  taxPercent: list(5, 10, 15, 20),
  rotation: list(-45, 0, 45, 90),
};

/** The quick values for a number field: its own `presets`, else the shared list for its name, limited to min / max. */
export function presetsFor(field: Pick<OptionField, "name" | "type" | "min" | "max"> & { presets?: Preset[] }): Preset[] {
  if (field.type !== "number") return [];
  const own = field.presets ?? COMMON_PRESETS[field.name] ?? [];
  const inRange = own.filter((p) => (field.min === undefined || p.value >= field.min) && (field.max === undefined || p.value <= field.max));
  return inRange.length >= 2 ? inRange : [];
}
