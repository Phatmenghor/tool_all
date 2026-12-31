/* Khmer mode: report keys, enumerations, descriptive names and reference prose are Khmer; colour values stay as they are. */
import { afterEach, describe, expect, it } from "vitest";
import { COLOR_TOOLS } from "../index";
import { FileOut, TextOut } from "../../shared/report";
import { KEY_KH, khColorName, khText } from "../core/kh";
import { describeColor } from "../core/kit";
import { parseColor } from "../core/space";

const run = async (slug: string, i = 0) =>
  (await COLOR_TOOLS[slug].run({ text: "", files: [], options: COLOR_TOOLS[slug].examples[i] })) as Record<string, unknown>;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const KHMER = /[\u1780-\u17ff]/;
const flatKeys = (v: unknown, out: string[] = []): string[] => {
  if (Array.isArray(v)) v.forEach((x) => flatKeys(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (out.push(k), flatKeys(x, out));
  return out;
};

afterEach(() => setLang("en"));

describe("Khmer colour reports", () => {
  it("keeps English output untouched when the page is English", async () => {
    setLang("en");
    const r = await run("color-saturation-calculator");
    expect(Object.keys(r)).toContain("metric");
    expect(JSON.stringify(r)).not.toMatch(KHMER);
  });

  it("renames report keys and table columns to Khmer, keeping colour values", async () => {
    setLang("km");
    const en = await (async () => (setLang("en"), run("color-wheel-reference")))();
    setLang("km");
    const kh = await run("color-wheel-reference");
    expect(JSON.stringify(kh)).toContain(KEY_KH.divisions);
    expect(flatKeys(kh)).not.toContain("angleDeg");
    expect(flatKeys(kh)).toContain(KEY_KH.angleDeg);
    expect(Object.keys(en)).toContain("divisions");
  });

  it("translates titles, summaries and notes of the reference tools", async () => {
    setLang("km");
    for (const slug of [
      "color-psychology-reference",
      "color-space-reference",
      "color-temperature-reference",
      "color-theory-reference",
      "css-blend-modes-reference",
    ]) {
      const r = await run(slug);
      const title = Object.entries(r).find(([k]) => k === KEY_KH.title)?.[1];
      expect(String(title), slug).toMatch(KHMER);
      expect(String(r[KEY_KH.summary]), slug).toMatch(KHMER);
      expect(Object.keys(r), slug).not.toContain("title");
      expect(Object.keys(r), slug).not.toContain("summary");
    }
  });

  it("translates colour-vision condition names and keeps the matrix source Khmer", async () => {
    setLang("km");
    const r = await run("color-vision-deficiency-simulator");
    const text = JSON.stringify(r);
    expect(text).not.toContain("Matrix Source");
    expect(text).not.toMatch(/"matrixSource"/);
    expect(text).toMatch(KHMER);
  });

  it("describes colours in Khmer without changing the English names", () => {
    const c = parseColor("#1e3a8a", "color");
    setLang("en");
    const en = describeColor(c);
    setLang("km");
    expect(describeColor(c)).toMatch(KHMER);
    expect(khColorName("Vivid Dark Blue")).toBe("ខៀវចាស់ ស្រស់");
    expect(khColorName("Light Grey")).toBe("ប្រផេះស្រាល");
    expect(en).toMatch(/Blue|Indigo/);
  });

  it("leaves unknown text and CSS keywords alone", () => {
    expect(khText("rebeccapurple")).toBe("rebeccapurple");
    expect(khText("#1e90ff")).toBe("#1e90ff");
    expect(khText("limegreen (nearest)")).toBe("limegreen (ជិតបំផុត)");
  });

  it("shows no English result heading for any tool example in Khmer", async () => {
    setLang("km");
    const english: string[] = [];
    const reserved = new Set(["swatches", "previewCss", "baseColor", "width", "height", "localProcessing"]);
    for (const [slug, tool] of Object.entries(COLOR_TOOLS)) {
      const res = await tool.run({ text: "", files: [], options: tool.examples[0] });
      if (res instanceof TextOut || res instanceof FileOut) continue;
      const r = res as Record<string, unknown>;
      for (const k of Object.keys(r)) if (/^[a-z][A-Za-z0-9]*$/.test(k) && !reserved.has(k) && !KHMER.test(k)) english.push(`${slug}:${k}`);
    }
    // Top-level keys that are technical names (formats, spaces, channels) are allowed; report them so new ones are noticed.
    const allowed =
      /:(hex|hex8|rgb|rgba|hsl|hsla|hsv|hwb|cmyk|lab|lch|oklab|oklch|xyz|css|sass|a|b|c|h|l|r|g|s|x|y|x1|x2|y1|y2|[0-9]+|A[0-9]+|display-p3|displayP3|srgb|prophoto|rec2020|adobeRgb|a98Rgb|prophotoRgb|linearLight|yuv|ycbcr|hsi|tokens|bytes|red|green|blue|white-black)$/;
    expect(english.filter((x) => !allowed.test(x))).toEqual([]);
  });

  it("translates the per-row terms and details of every reference tool", async () => {
    const slugs = Object.keys(COLOR_TOOLS).filter((s) => s.endsWith("-reference"));
    expect(slugs.length).toBeGreaterThanOrEqual(25);
    const rowTexts: string[] = [];
    const collect = (v: unknown, key = "") => {
      if (Array.isArray(v)) v.forEach((x) => collect(x, key));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) collect(x, k);
      else if (typeof v === "string" && (key === KEY_KH.term || key === KEY_KH.detail)) rowTexts.push(v);
    };
    let withRows = 0;
    for (const slug of slugs) {
      setLang("en");
      const en = await run(slug);
      setLang("km");
      const kh = await run(slug);
      rowTexts.length = 0;
      collect(kh);
      if (!rowTexts.length) continue;
      withRows++;
      const PROPER = new Set(["sRGB", "Display P3", "CIE XYZ / Lab / LCH", "OKLab / OKLCH", "Delta E", "color()", "color-mix()"]);
      for (const t of rowTexts.filter((x) => !PROPER.has(x))) expect(t, `${slug}: ${t}`).toMatch(KHMER);
      expect(JSON.stringify(en), slug).not.toMatch(KHMER);
    }
    expect(withRows).toBeGreaterThanOrEqual(25);
  });

  it("gives every descriptive RAL and palette name a Khmer name", async () => {
    const { RAL_CLASSIC, OKABE_ITO, PAUL_TOL_MUTED } = (await import("../data/palettes")) as unknown as {
      RAL_CLASSIC: { name: string }[];
      OKABE_ITO: { name: string }[];
      PAUL_TOL_MUTED: { name: string }[];
    };
    for (const n of [...RAL_CLASSIC, ...OKABE_ITO, ...PAUL_TOL_MUTED].map((x) => x.name)) {
      const kh = khText(n);
      // Names that are a plain colour word are translated by the shared colour-name table; all others by the palette table.
      expect(kh, n).toMatch(KHMER);
    }
  });
});
