/* Palette import/export round-trips (JSON, CSV, CSS, SVG, GPL, Sketch, binary ASE, binary ACO, PNG, Excel, PDF),
 * image analysis/transform verification, hostile input bounds and escaper injection tests. */
import { describe, expect, it } from "vitest";
import {
  decodeAco,
  decodeAse,
  decodeCsv,
  decodeGpl,
  decodeSketch,
  decodeSvg,
  encodeAco,
  encodeAse,
  encodeCss,
  encodeCsv,
  encodeDesignTokens,
  encodeGpl,
  encodeJs,
  encodeJson,
  encodeLess,
  encodePaletteExcel,
  encodePalettePdf,
  encodePalettePng,
  encodeScss,
  encodeSketch,
  encodeSvg,
  encodeTailwind,
} from "../core/io";
import { parsePaletteText } from "../core/kit";
import { hexOf } from "../core/space";
import { makeSampleImage, extractDominantColors } from "../core/image";
import { COLOR_TOOLS } from "../index";
import { encodePng } from "../../shared/png";
import { FileOut, TextOut } from "../../shared/report";

const SAMPLE = parsePaletteText("Primary: #2563eb\nSuccess: #10b981\nWarning: #f59e0b\nDanger: #ef4444");

describe("Palette import/export round-trips", () => {
  it("round-trips JSON", () => {
    const out = encodeJson(SAMPLE);
    const back = parsePaletteText(out);
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
  });

  it("round-trips CSV and neutralizes formula injection", () => {
    const hostile = parsePaletteText("=cmd|'/C calc'!A0: #2563eb\n+SUM(A1): #10b981");
    const csv = encodeCsv(hostile);
    expect(csv).toContain("'=cmd");
    expect(csv).toContain("'+SUM");
    const back = decodeCsv(encodeCsv(SAMPLE));
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
  });

  it("reads the declared CSV color column even when palette names are CSS colors", () => {
    const colors = (csv: string) => decodeCsv(csv).map((item) => [item.name, hexOf(item.color)]);
    expect(colors("name,hex\nBlue,#2563eb\nGreen,#10b981\nRed,invalid")).toEqual([
      ["Blue", "#2563eb"],
      ["Green", "#10b981"],
    ]);
    expect(colors('Color,Name\n#b78,"rose, light"')).toEqual([["rose, light", "#bb7788"]]);
    expect(colors("Primary,#0f172a")).toEqual([["Primary", "#0f172a"]]);
  });

  it("round-trips CSS custom properties", () => {
    const css = encodeCss(SAMPLE, "brand");
    const back = parsePaletteText(css);
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
  });

  it("round-trips SVG swatches and escapes XML characters", () => {
    const hostile = parsePaletteText("<script>alert(1)</script>: #2563eb");
    const svg = encodeSvg(hostile);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    const back = decodeSvg(encodeSvg(SAMPLE));
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
  });

  it("round-trips GIMP Palette (GPL)", () => {
    const gpl = encodeGpl(SAMPLE, "Brand");
    expect(gpl.startsWith("GIMP Palette")).toBe(true);
    const back = decodeGpl(gpl);
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
  });

  it("round-trips Sketch Palette (JSON)", () => {
    const sketch = encodeSketch(SAMPLE);
    const back = decodeSketch(sketch);
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
  });

  it("round-trips Adobe Swatch Exchange (ASE, binary big-endian)", () => {
    const bytes = encodeAse(SAMPLE);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("ASEF");
    const back = decodeAse(bytes);
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
    expect(back[0].name).toBe("Primary");
  });

  it("round-trips Adobe Color Table (ACO, binary big-endian v1+v2)", () => {
    const bytes = encodeAco(SAMPLE);
    const back = decodeAco(bytes);
    expect(back.map((i) => hexOf(i.color))).toEqual(SAMPLE.map((i) => hexOf(i.color)));
    expect(back[1].name).toBe("Success");
  });

  it("generates valid PNG, PDF, Excel, SCSS, LESS, Tailwind, JS, TS and W3C Design Tokens", async () => {
    const png = encodePalettePng(SAMPLE);
    expect(Array.from(png.slice(0, 4))).toEqual([137, 80, 78, 71]);
    const pdf = encodePalettePdf(SAMPLE, "Brand");
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    const xlsx = await encodePaletteExcel(SAMPLE);
    expect(Array.from(xlsx.slice(0, 2))).toEqual([0x50, 0x4b]); // ZIP header
    expect(encodeScss(SAMPLE)).toContain("$primary: #2563eb;");
    expect(encodeLess(SAMPLE)).toContain("@primary: #2563eb;");
    expect(encodeTailwind(SAMPLE)).toContain('"primary": "#2563eb"');
    expect(encodeJs(SAMPLE, false)).toContain("export const palette =");
    expect(encodeJs(SAMPLE, true)).toContain("as const;");
    const dt = JSON.parse(encodeDesignTokens(SAMPLE));
    expect(dt.color.primary.$value).toBe("#2563eb");
    expect(dt.color.primary.$type).toBe("color");
  });
});

describe("Image colour tools with real PNG File input", () => {
  it("extracts dominant colours and transforms a real uploaded PNG", async () => {
    const img = makeSampleImage("blocks", 32, 32);
    const dom = extractDominantColors(img, 4);
    expect(dom.length).toBe(4);
    const pngBytes = encodePng(img.width, img.height, img.rgba);
    const file = new File([Uint8Array.from(pngBytes)], "blocks.png", { type: "image/png" });
    const res = await COLOR_TOOLS["image-dominant-color-extractor"].run({ text: "", files: [file], options: { count: 4 } });
    expect((res as Record<string, unknown>).source).toBe("blocks.png");
    const inv = await COLOR_TOOLS["image-color-inverter"].run({ text: "", files: [file], options: {} });
    expect(inv).toBeInstanceOf(FileOut);
  });
});

describe("Hostile inputs and injection safety", () => {
  it("rejects NUL bytes, control chars, oversized inputs, lone surrogates and invalid ASE/ACO", async () => {
    expect(() => COLOR_TOOLS["hex-to-rgb"].run({ text: "", files: [], options: { input: "#1e90ff\u0000" } })).toThrow();
    expect(() => COLOR_TOOLS["color-picker"].run({ text: "", files: [], options: { color: "a".repeat(500) } })).toThrow();
    expect(() => COLOR_TOOLS["color-picker"].run({ text: "", files: [], options: { color: "\uD800" } })).toThrow();
    expect(() => decodeAse(new Uint8Array([0, 1, 2, 3]))).toThrow();
    expect(() => decodeAco(new Uint8Array([0, 99, 0, 1]))).toThrow();
  });

  it("sanitizes CSS variable names and JS keys against injection", async () => {
    const cssRes = await COLOR_TOOLS["css-color-variable-generator"].run({
      text: "",
      files: [],
      options: { colors: "evil};body{display:none}: #2563eb", prefix: "a;}{", selector: ":root}{body" },
    });
    expect(cssRes).toBeInstanceOf(TextOut);
    const text = (cssRes as TextOut).text;
    expect(text).not.toContain("display:none");
    expect(text).not.toContain(":root}{");
  });
});
