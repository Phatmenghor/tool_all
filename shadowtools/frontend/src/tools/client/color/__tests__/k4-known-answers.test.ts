import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "color-tools";
const engine = (slug: string, options: Record<string, unknown>) => run(category, slug, options);

for (const [slug, options, expected] of [
  ["color-brightness-calculator", { colors: "#ff8000" }, { perceivedBrightnessYiq: 151.38 }],
  ["color-saturation-calculator", { colors: "#cc9966" }, { hslSaturationPercent: 50 }],
  ["color-hue-calculator", { colors: "#00ff80" }, { hslHueDeg: 150.12 }],
  ["color-format-detector", { colors: "#1234" }, { format: "hex4", hex: "#11223344", valid: true }],
  ["color-code-validator", { colors: "#12" }, { valid: false, hex: null }],
] as const) {
  kat(category, slug, "CSS Color and hand-calculated channels", async () => {
    expect((await engine(slug, options)).results[0]).toMatchObject(expected);
    await expect(engine(slug, { colors: "" })).rejects.toThrow();
  });
}

for (const [slug, color, expected] of [
  ["color-channel-inspector", "#1ab2f980", { r: 26, g: 178, b: 249, a: 128 }],
  ["rgb-channel-splitter", "#97de0b", { r: 151, g: 222, b: 11, a: 255 }],
] as const) {
  kat(category, slug, "hexadecimal byte arithmetic", async () => {
    const { rgbBytes, swatches } = await engine(slug, { color });
    expect(rgbBytes).toEqual(expected);
    const hex = (n: number) => n.toString(16).padStart(2, "0");
    expect(swatches.slice(1).map(({ hex }: { hex: string }) => hex)).toEqual([
      `#${hex(expected.r)}0000ff`,
      `#00${hex(expected.g)}00ff`,
      `#0000${hex(expected.b)}ff`,
    ]);
  });
}

kat(category, "color-code-extractor", "hand-identified CSS tokens", async () => {
  const r = await engine("color-code-extractor", { text: "a{color:#ace;outline:rgb(17 19 23);border:#12}" });
  expect(r.matches).toEqual([
    { raw: "#ace", hex: "#aaccee" },
    { raw: "rgb(17 19 23)", hex: "#111317" },
  ]);
});

kat(category, "color-duplicate-finder", "CSS named color and hand counts", async () => {
  const r = await engine("color-duplicate-finder", { colors: "navy\n#000080\n#008080\nNAVY" });
  expect(r).toMatchObject({ uniqueCount: 2, duplicates: [{ hex: "#000080", count: 3 }] });
});

kat(category, "color-duplicate-remover", "CSS hex expansion and first-occurrence order", async () => {
  const r = await engine("color-duplicate-remover", { colors: "#abc\n#232323\n#AABBCC\n#0f0" });
  expect(r.cleanedHexList).toEqual(["#aabbcc", "#232323", "#00ff00"]);
});

kat(category, "color-list-sorter", "WCAG relative luminance ordering", async () => {
  const r = await engine("color-list-sorter", { colors: "#0f0\n#00f\n#f00\n#000", sortBy: "luminance" });
  expect(r.sorted).toEqual(["#000000", "#0000ff", "#ff0000", "#00ff00"]);
});

kat(category, "color-frequency-analyzer", "hand counts over 1,000 colors", async () => {
  const colors = [...Array<string>(750).fill("#168b73"), ...Array<string>(250).fill("#feac82")].join("\n");
  const r = await engine("color-frequency-analyzer", { colors });
  expect(r.frequencies).toEqual([
    { hex: "#168b73", count: 750, percent: 75 },
    { hex: "#feac82", count: 250, percent: 25 },
  ]);
});

for (const [slug, input, hex] of [
  ["json-color-palette-importer", '{"violet":"#a8b"}', "#aa88bb"],
  ["csv-color-palette-importer", 'name,hex\n"rose, light",#b78', "#bb7788"],
  ["css-color-palette-importer", ":root { --fern: rgb(37 81 46); }", "#25512e"],
  ["svg-color-palette-importer", '<svg xmlns="http://www.w3.org/2000/svg"><circle fill="#aef" /></svg>', "#aaeeff"],
  ["gimp-palette-importer", "GIMP Palette\nName: Trial\n#\n 12 34 56\tDusk", "#0c2238"],
  ["color-palette-importer", '{"sand":"#e6c297"}', "#e6c297"],
] as const) {
  kat(category, slug, "hand-authored palette and CSS hex arithmetic", async () => {
    const r = await engine(slug, { input });
    expect(r.colors.map((color: { hex: string }) => color.hex)).toEqual([hex]);
    await expect(engine(slug, { input: "" })).rejects.toThrow();
  });
}

kat(category, "color-palette-to-svg", "SVG DOM parser and CSS hexadecimal alpha", async () => {
  const svg = await engine("color-palette-to-svg", { colors: "Mint & Lime: #18ac8c80\nLagoon: #04c" });
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  expect(Array.from(doc.querySelectorAll("rect"), (rect) => rect.getAttribute("fill"))).toEqual(["#18ac8c80", "#0044cc"]);
  expect(doc.querySelector("text")?.textContent).toBe("Mint & Lime");
});

kat(category, "svg-color-palette-importer", "CSS hex4 alpha expansion", async () => {
  const r = await engine("svg-color-palette-importer", { input: '<svg><rect fill="#12a8"/></svg>' });
  expect(r.colors).toEqual([{ name: "#1122aa88", hex: "#1122aa88" }]);
});

kat(category, "color-palette-to-json", "JSON parser and CSS short-hex expansion", async () => {
  const result = await engine("color-palette-to-json", { colors: "Mocha: #853\nMist: #ddd7" });
  expect(JSON.parse(result)).toMatchObject([
    { name: "Mocha", hex: "#885533" },
    { name: "Mist", hex: "#dddddd77" },
  ]);
});

for (const [slug, colors, expected, options] of [
  ["color-palette-to-csv", "Sea, Deep: #036", /^"Sea, Deep",#003366,/m, {}],
  ["color-palette-to-css", "Cloud Cover: #5af", /--day-cloud-cover: #55aaff;/, { name: "day" }],
  ["color-palette-to-scss", "Sand Bar: #eb9", /^\$sand-bar: #eebb99;$/m, {}],
  ["color-palette-to-less", "Rock Pool: #468", /^@rock-pool: #446688;$/m, {}],
  ["color-palette-to-tailwind-css", "Rain Cloud: #38a", /"rain-cloud": "#3388aa"/, {}],
  ["color-palette-to-typescript", "accentAlert: #fed", /accentAlert: "#ffeedd",\n} as const;/, {}],
  ["color-palette-to-gimp-palette", "Lichen: #7b6c29", /^123 +108 +41\tLichen$/m, {}],
  ["color-palette-exporter", "Pine: #182", /^@pine: #118822;$/m, { format: "less" }],
] as const) {
  kat(category, slug, "format grammar and hand-calculated sRGB values", async () => {
    expect(await engine(slug, { colors, ...options })).toMatch(expected);
    await expect(engine(slug, { colors: "", ...options })).rejects.toThrow();
  });
}

kat(category, "color-palette-to-javascript", "JavaScript JSON literal grammar", async () => {
  const result = await engine("color-palette-to-javascript", { colors: "rose: #fde\nsnow: #fff" });
  expect(result).toBe('export const palette = {\n  rose: "#ffddee",\n  snow: "#ffffff",\n};\n');
});

kat(category, "color-palette-to-design-tokens", "JSON parser and design-token color value", async () => {
  const result = await engine("color-palette-to-design-tokens", { colors: "Highlight: #adbf" });
  expect(JSON.parse(result)).toEqual({ color: { highlight: { $type: "color", $value: "#aaddbb" } } });
});

kat(category, "color-palette-to-sketch-palette", "sRGB fractions from CSS RGB channels", async () => {
  const result = JSON.parse(await engine("color-palette-to-sketch-palette", { colors: "rgba(255 0 51 / 0.25)" }));
  expect(result.colors).toEqual([{ red: 1, green: 0, blue: 0.2, alpha: 0.25 }]);
});

for (const [slug, options, expected] of [
  ["css-background-color-generator", { color: "#334" }, "background-color: #333344;\ncolor: #ffffff;"],
  ["css-border-color-generator", { color: "#aabbcc44", style: "dashed", width: 3 }, "border: 3px dashed #aabbcc44;"],
  ["css-outline-color-generator", { color: "#0a5", width: 4, offset: 7 }, "outline: 4px solid #00aa55;\noutline-offset: 7px;"],
  ["css-selection-color-generator", { color: "#ff9" }, "::selection {\n  background-color: #ffff99;\n  color: #000000;\n}"],
  ["css-scrollbar-color-generator", { color: "#ab0", track: "#123" }, "scrollbar-color: #aabb00 #112233;\nscrollbar-width: thin;"],
  ["css-accent-color-generator", { color: "#bdf" }, "accent-color: #bbddff;"],
  ["css-theme-color-generator", { color: "#ab2" }, '<meta name="theme-color" content="#aabb22" />\n:root { --theme-color: #aabb22; }'],
] as const) {
  kat(category, slug, "CSS declarations with hand-expanded sRGB", async () => {
    expect((await engine(slug, options)).css).toBe(expected);
    await expect(engine(slug, { ...options, color: "not-a-color" })).rejects.toThrow();
  });
}

for (const [slug, options, expected] of [
  ["css-gradient-generator", { type: "conic", angle: 15, stops: "#fea\n#abc" }, "conic-gradient(from 15deg, #ffeeaa, #aabbcc)"],
  ["linear-gradient-generator", { angle: 31, stops: "#5b7 12%\n#b24 79%" }, "linear-gradient(31deg, #55bb77 12%, #bb2244 79%)"],
  [
    "radial-gradient-generator",
    { shape: "circle", position: "bottom", stops: "#ee2\n#651" },
    "radial-gradient(circle at bottom, #eeee22, #665511)",
  ],
  ["conic-gradient-generator", { angle: 97, position: "top", stops: "#f99\n#31b" }, "conic-gradient(from 97deg at top, #ff9999, #3311bb)"],
  [
    "repeating-linear-gradient-generator",
    { angle: 66, repeatLength: 21, stops: "#181\n#bbc" },
    "repeating-linear-gradient(66deg, #118811 0%, #bbbbcc 21%)",
  ],
  [
    "repeating-radial-gradient-generator",
    { shape: "ellipse", repeatLength: 13, stops: "#26a\n#e78" },
    "repeating-radial-gradient(ellipse, #2266aa 0%, #ee7788 13%)",
  ],
  [
    "repeating-conic-gradient-generator",
    { angle: 35, repeatLength: 11, stops: "#640\n#fee" },
    "repeating-conic-gradient(from 35deg, #664400 0%, #ffeeee 11%)",
  ],
] as const) {
  kat(category, slug, "CSS Images gradient grammar and sRGB hex expansion", async () => {
    expect((await engine(slug, options)).css).toBe(expected);
    await expect(engine(slug, { ...options, stops: "#fff" })).rejects.toThrow();
  });
}

kat(category, "gradient-angle-calculator", "coordinate geometry", async () => {
  const result = await engine("gradient-angle-calculator", { mode: "points", x1: -10, y1: 5, x2: -30, y2: 5, width: 70, height: 11 });
  expect(result).toMatchObject({
    angleDegrees: 270,
    gradientLinePx: 70,
    svgCoordinatesObjectBoundingBox: { x1: 1, y1: 0.5, x2: 0, y2: 0.5 },
  });
});

kat(category, "gradient-color-extractor", "CSS Images color-stop fixup", async () => {
  const r = await engine("gradient-color-extractor", { gradient: "linear-gradient(#c73 10% 60%, #142, #e71 40%, #ad2 100%)" });
  expect(r.stops.map(({ hex, position }: { hex: string; position: number }) => [hex, position])).toEqual([
    ["#cc7733", 10],
    ["#cc7733", 60],
    ["#114422", 60],
    ["#ee7711", 60],
    ["#aadd22", 100],
  ]);
});

kat(category, "gradient-interpolation-tool", "component-wise sRGB interpolation", async () => {
  const r = await engine("gradient-interpolation-tool", { gradient: "linear-gradient(#002080, #c06000)", positions: "25, 75" });
  expect(r.samples.map(({ hex }: { hex: string }) => hex)).toEqual(["#303060ff", "#905020ff"]);
});

kat(category, "gradient-reverser", "reflection of explicit stop positions", async () => {
  const r = await engine("gradient-reverser", { gradient: "linear-gradient(70deg, #f31 10%, #137 68%)" });
  expect(r.css).toBe("linear-gradient(70deg, #113377 32%, #ff3311 90%)");
});
