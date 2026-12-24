/* Published colour vectors: sRGB/P3, Lab/LCH (D50 and D65), OKLab/OKLCH (Ottosson), Delta E (Sharma et al.), WCAG, APCA, CSS names. */
import { describe, expect, it } from "vitest";
import { converter } from "culori/fn";
import {
  apcaContrast,
  contrastRatio,
  deltaE2000,
  deltaE76,
  deltaE94,
  kelvinToRgb,
  relativeLuminance,
  simulateCvd,
  type Lab,
} from "../core/metrics";
import { NAMED_HEX, formatColor, parseColor, tryParse, hexOf, toSrgb } from "../core/space";

const close = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);
const ch = (c: object, k: string) => (c as Record<string, number>)[k];

describe("colour spaces", () => {
  it("sRGB red in Display P3", () => {
    const p = converter("p3")(parseColor("#ff0000"));
    close(ch(p, "r"), 0.91749, 0.0005);
    close(ch(p, "g"), 0.20029, 0.0005);
    close(ch(p, "b"), 0.13856, 0.0005);
  });
  it("CIE Lab D50 (CSS) and D65 of sRGB red", () => {
    const d50 = converter("lab")(parseColor("#ff0000"));
    close(ch(d50, "l"), 54.29, 0.02);
    close(ch(d50, "a"), 80.8, 0.05);
    close(ch(d50, "b"), 69.89, 0.05);
    const d65 = converter("lab65")(parseColor("#ff0000"));
    close(ch(d65, "l"), 53.2408, 0.01);
    close(ch(d65, "a"), 80.0925, 0.02);
    close(ch(d65, "b"), 67.2032, 0.02);
    expect(formatColor(parseColor("#ff0000"), "lch", { whitePoint: "d50" }).text).toMatch(/^lch\(54\.29 106\.8\d? 40\.8\d?\)$/);
  });
  it("OKLab and OKLCH (Ottosson reference values)", () => {
    const ok = (x: number, y: number, z: number) => converter("oklab")({ mode: "xyz65", x, y, z });
    const w = ok(0.95, 1, 1.089);
    close(ch(w, "l"), 1, 0.002);
    const r = ok(1, 0, 0);
    close(ch(r, "l"), 0.45, 0.002);
    close(ch(r, "a"), 1.236, 0.002);
    close(ch(r, "b"), -0.019, 0.002);
    const g = ok(0, 1, 0);
    close(ch(g, "l"), 0.922, 0.002);
    close(ch(g, "a"), -0.671, 0.002);
    close(ch(g, "b"), 0.263, 0.002);
    const b = ok(0, 0, 1);
    close(ch(b, "l"), 0.153, 0.002);
    close(ch(b, "a"), -1.415, 0.002);
    close(ch(b, "b"), -0.449, 0.002);
    expect(formatColor(parseColor("#ff0000"), "oklch").text).toBe("oklch(0.628 0.2577 29.23)");
  });
  it("148 CSS named colours with the right values", () => {
    expect(Object.keys(NAMED_HEX)).toHaveLength(148);
    expect(hexOf(parseColor("rebeccapurple"))).toBe("#663399");
    expect(hexOf(parseColor("CornflowerBlue"))).toBe("#6495ed");
  });
  it("hex, rgb and hsl round trip", () => {
    expect(formatColor(parseColor("#1e90ff"), "rgb").text).toBe("rgb(30, 144, 255)");
    expect(formatColor(parseColor("rgb(30 144 255)"), "hex").text).toBe("#1e90ff");
    expect(formatColor(parseColor("#1e90ff"), "hsl").text).toBe("hsl(209.6, 100%, 55.88%)");
    expect(hexOf(parseColor("hsl(209.6 100% 55.88%)"))).toBe("#1e90ff");
    expect(hexOf(parseColor("#f80c"), "map", true)).toBe("#ff8800cc");
  });
  it("maps out-of-gamut colours with CSS Color 4 instead of clipping", () => {
    const c = parseColor("oklch(0.7 0.4 150)");
    const mapped = toSrgb(c, "map");
    const clipped = toSrgb(c, "clip");
    expect(mapped.outOfGamut).toBe(true);
    expect(mapped.how).toBe("css-gamut-map");
    expect(clipped.how).toBe("clip");
    expect(hexOf(c, "map")).not.toBe(hexOf(c, "clip"));
  });
  it("rejects garbage and hostile text", () => {
    expect(tryParse("not a color")).toBeUndefined();
    expect(tryParse("#12")).toBeUndefined();
    expect(tryParse("x".repeat(5000))).toBeUndefined();
    expect(tryParse("rgb(1,2,3)\u0000")).toBeUndefined();
    expect(() => parseColor("")).toThrow();
  });
});

describe("Delta E", () => {
  const pairs: [Lab, Lab, number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, -1.1848, -84.8006], [50, 0, -82.7485], 1.0],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [61, -5, 29], 22.8977],
    [[50, 2.5, 0], [56, -27, -3], 31.903],
    [[50, 2.5, 0], [58, 24, 15], 19.4535],
    [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];
  it.each(pairs)("CIEDE2000 Sharma pair %j vs %j", (a, b, expected) => close(deltaE2000(a, b), expected, 0.0001));
  it("CIE76 and CIE94", () => {
    close(deltaE76([50, 2.6772, -79.7751], [50, 0, -82.7485]), 4.0011, 0.0005);
    close(deltaE94([50, 2.6772, -79.7751], [50, 0, -82.7485]), 1.395, 0.0005);
  });
});

describe("accessibility maths", () => {
  it("WCAG contrast", () => {
    close(contrastRatio(parseColor("#000"), parseColor("#fff")), 21, 1e-9);
    close(contrastRatio(parseColor("#777"), parseColor("#fff")), 4.48, 0.01);
    close(relativeLuminance(parseColor("#fff")), 1, 1e-9);
    close(relativeLuminance(parseColor("#ff0000")), 0.2126, 1e-4);
  });
  it("APCA-W3 0.0.98G-4g reference pairs", () => {
    close(apcaContrast(parseColor("#000"), parseColor("#fff")), 106.04, 0.05);
    close(apcaContrast(parseColor("#fff"), parseColor("#000")), -107.88, 0.05);
    expect(apcaContrast(parseColor("#888"), parseColor("#888"))).toBe(0);
  });
});

describe("simulations", () => {
  it("colour-vision matrices keep greys grey and move red", () => {
    const grey = parseColor("#808080");
    expect(hexOf(simulateCvd(grey, "deutan"))).toBe("#808080");
    expect(hexOf(simulateCvd(parseColor("#ff0000"), "protan"))).not.toBe("#ff0000");
    expect(hexOf(simulateCvd(parseColor("#336699"), "protan", 0))).toBe("#336699");
  });
  it("black-body colour", () => {
    expect(hexOf(kelvinToRgb(6600))).toBe("#ffffff");
    expect(hexOf(kelvinToRgb(6500))).toBe("#fffefa");
    expect(hexOf(kelvinToRgb(2700))).toMatch(/^#ff[a-f0-9]{4}$/);
  });
});
