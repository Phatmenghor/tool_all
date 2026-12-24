/* Colour generators shared by the random pickers, palette generators and themes. All colours are produced in OKLCH and gamut-mapped to sRGB. */
import { fromOklch } from "./metrics";
import { fromBytes, type Col } from "./space";

export const STYLES = [
  "any",
  "pastel",
  "neon",
  "dark",
  "light",
  "warm",
  "cool",
  "neutral",
  "vintage",
  "earth",
  "web-safe",
] as const;
export type Style = (typeof STYLES)[number];

type Rand = () => number;
const between = (r: Rand, lo: number, hi: number) => lo + (hi - lo) * r();

/** One colour of the given style. `hue` pins the hue (degrees) when given. */
export function generateColor(style: Style, r: Rand, hue?: number): Col {
  const h = hue ?? r() * 360;
  switch (style) {
    case "any":
      return fromBytes(Math.floor(r() * 256), Math.floor(r() * 256), Math.floor(r() * 256));
    case "pastel":
      return fromOklch(between(r, 0.85, 0.94), between(r, 0.04, 0.09), h);
    case "neon":
      return fromOklch(between(r, 0.78, 0.92), 0.4, h);
    case "dark":
      return fromOklch(between(r, 0.12, 0.32), between(r, 0.02, 0.12), h);
    case "light":
      return fromOklch(between(r, 0.88, 0.97), between(r, 0.01, 0.06), h);
    case "warm":
      return fromOklch(between(r, 0.6, 0.85), between(r, 0.08, 0.2), hue ?? between(r, 15, 95));
    case "cool":
      return fromOklch(between(r, 0.55, 0.85), between(r, 0.06, 0.16), hue ?? between(r, 180, 280));
    case "neutral":
      return fromOklch(between(r, 0.2, 0.92), between(r, 0, 0.025), h);
    case "vintage":
      return fromOklch(between(r, 0.55, 0.82), between(r, 0.03, 0.08), hue ?? between(r, 40, 110));
    case "earth":
      return fromOklch(between(r, 0.35, 0.7), between(r, 0.04, 0.11), hue ?? between(r, 45, 150));
    case "web-safe": {
      const v = () => Math.floor(r() * 6) * 51;
      return fromBytes(v(), v(), v());
    }
  }
}
