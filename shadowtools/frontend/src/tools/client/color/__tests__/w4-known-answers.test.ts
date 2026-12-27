/* Color tools against color-convert, the CSS named colour table, and formulas written here from CSS Color 4,
   WCAG 2.x, W3C Compositing, CIE76/CIE94 and the Sharma et al. CIEDE2000 test data. */
// @ts-expect-error no type declarations ship with color-convert
import cc from "color-convert";
// @ts-expect-error no type declarations ship with color-name
import names from "color-name";
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const C = "color-tools" as const;
type RGB = [number, number, number];
const T = (slug: string, o: Record<string, unknown>) => run(C, slug, o);
const lines = async (slug: string, input: string, o: Record<string, unknown> = {}) =>
  ((await T(slug, { input, ...o })) as string).trim().split("\n");
const nums = (s: string) => (s.match(/-?\d*\.?\d+(e-?\d+)?/g) ?? []).map(Number);
const near = (got: number[], want: number[], tol: number, label: string) => {
  expect(got.length, `${label} ${got}`).toBe(want.length);
  got.forEach((g, i) => expect(Math.abs(g - want[i]), `${label}: got ${got} want ${want}`).toBeLessThanOrEqual(tol));
};

const RGBS: RGB[] = [
  [0, 0, 0],
  [255, 255, 255],
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
  [30, 144, 255],
  [102, 51, 153],
  [128, 128, 128],
  [255, 136, 0],
  [1, 2, 3],
  [250, 128, 114],
  [17, 24, 39],
];
const hex = (c: RGB) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const linRgb = (c: RGB) => c.map((v) => lin(v / 255)) as RGB;
const mul = (m: number[][], v: number[]) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const M_XYZ = [
  [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
  [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
  [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
];
const xyz65 = (c: RGB) => mul(M_XYZ, linRgb(c));
const BRADFORD_D50 = [
  [1.0479298208405488, 0.022946793341019088, -0.05019222954313557],
  [0.029627815688159344, 0.990434484573249, -0.01707382502938514],
  [-0.009243058152591178, 0.015055144896577895, 0.7518742899580008],
];
const D50 = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];
const D65 = [0.3127 / 0.329, 1, (1 - 0.3127 - 0.329) / 0.329];
const labOf = (xyz: number[], white: number[]) => {
  const f = xyz.map((v, i) => {
    const t = v / white[i];
    return t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116;
  });
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
};
const lab50 = (c: RGB) => labOf(mul(BRADFORD_D50, xyz65(c)), D50);
const lch = (lab: number[]) => [lab[0], Math.hypot(lab[1], lab[2]), ((Math.atan2(lab[2], lab[1]) * 180) / Math.PI + 360) % 360];
const oklab = (c: RGB) => {
  const [r, g, b] = linRgb(c);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const lum = (c: RGB) => {
  const [r, g, b] = linRgb(c);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

/** Each line of output for RGBS must match want(c) numerically; hues are ignored for greys. */
const table = (
  slug: string,
  inOf: (c: RGB) => string,
  want: (c: RGB) => number[],
  tol: number,
  oracle: string,
  o: Record<string, unknown> = {},
) =>
  kat(C, slug, oracle, async () => {
    const out = await lines(slug, RGBS.map(inOf).join("\n"), o);
    expect(out).toHaveLength(RGBS.length);
    RGBS.forEach((c, i) => {
      const got = nums(out[i].replace(/^color\([\w-]+|^[a-z]+\(/, ""));
      const w = want(c);
      const grey = c[0] === c[1] && c[1] === c[2];
      if (grey && /hsl|hsv|hwb|hsi/.test(slug)) {
        got[0] = w[0] = 0;
      }
      if (grey && /lch/.test(slug)) {
        got[2] = w[2] = 0;
      }
      near(got, w, tol, `${slug} ${hex(c)}`);
    });
  });

describe("format converters", () => {
  const rgbText = (c: RGB) => c.join(" ");
  const sameRgb = (c: RGB) => [...c];
  table("hex-to-rgb", hex, sameRgb, 0, "identity");
  table("rgb-to-hex", rgbText, (c) => nums(hex(c)), 0, "identity");
  table("hex-to-rgba", hex, (c) => [...c, 1], 0, "identity");
  table(
    "rgba-to-hex",
    (c) => `rgba(${c.join(",")},1)`,
    (c) => nums(hex(c) + "ff"),
    0,
    "identity",
  );
  table("hex-to-hsl", hex, (c) => cc.rgb.hsl.raw(...c), 0.01, "color-convert");
  table("rgb-to-hsl", rgbText, (c) => cc.rgb.hsl.raw(...c), 0.01, "color-convert");
  table("hex-to-hsv", hex, (c) => cc.rgb.hsv.raw(...c), 0.01, "color-convert");
  table("rgb-to-hsv", rgbText, (c) => cc.rgb.hsv.raw(...c), 0.01, "color-convert");
  table("rgb-to-hwb", rgbText, (c) => cc.rgb.hwb.raw(...c), 0.01, "color-convert");
  table("hex-to-cmyk", hex, (c) => cc.rgb.cmyk.raw(...c), 0.01, "color-convert");
  table("rgb-to-cmyk", rgbText, (c) => cc.rgb.cmyk.raw(...c), 0.01, "color-convert");
  const back = (slug: string, conv: (c: RGB) => number[], fmt: (v: number[]) => string) =>
    table(slug, (c) => fmt(conv(c)), sameRgb, 0, "color-convert round trip");
  back(
    "hsl-to-rgb",
    (c) => cc.rgb.hsl.raw(...c),
    ([h, s, l]) => `hsl(${h} ${s}% ${l}%)`,
  );
  back(
    "hsv-to-rgb",
    (c) => cc.rgb.hsv.raw(...c),
    ([h, s, v]) => `${h} ${s} ${v}`,
  );
  back(
    "hwb-to-rgb",
    (c) => cc.rgb.hwb.raw(...c),
    ([h, w, b]) => `${h} ${w} ${b}`,
  );
  back(
    "cmyk-to-rgb",
    (c) => cc.rgb.cmyk.raw(...c),
    (v) => `cmyk(${v.map((x) => x + "%").join(", ")})`,
  );
  table(
    "hsl-to-hex",
    (c) => {
      const [h, s, l] = cc.rgb.hsl.raw(...c);
      return `hsl(${h}, ${s}%, ${l}%)`;
    },
    (c) => nums(hex(c)),
    0,
    "color-convert round trip",
  );
  table(
    "hsv-to-hex",
    (c) => cc.rgb.hsv.raw(...c).join(" "),
    (c) => nums(hex(c)),
    0,
    "color-convert round trip",
  );
  table(
    "cmyk-to-hex",
    (c) =>
      `cmyk(${cc.rgb.cmyk
        .raw(...c)
        .map((x: number) => x + "%")
        .join(", ")})`,
    (c) => nums(hex(c)),
    0,
    "color-convert round trip",
  );
  table("rgb-to-lab", rgbText, lab50, 0.02, "CSS Color 4 matrices (D50)", { whitePoint: "d50" });
  table("rgb-to-lch", rgbText, (c) => lch(lab50(c)), 0.05, "CSS Color 4 matrices (D50)", { whitePoint: "d50" });
  table("lab-to-rgb", (c) => `lab(${lab50(c).join(" ")})`, sameRgb, 0, "CSS Color 4 round trip");
  table("lch-to-rgb", (c) => `lch(${lch(lab50(c)).join(" ")})`, sameRgb, 0, "CSS Color 4 round trip");
  table("rgb-to-xyz", rgbText, xyz65, 0.00002, "CSS Color 4 matrix (D65)");
  table("xyz-to-rgb", (c) => xyz65(c).join(" "), sameRgb, 0, "CSS Color 4 round trip");
  table("rgb-to-oklab", rgbText, oklab, 0.0006, "Ottosson OKLab formulas");
  table(
    "rgb-to-oklch",
    rgbText,
    (c) => {
      const [L, C2, H] = lch(oklab(c));
      return [L, C2, c[0] === c[1] && c[1] === c[2] ? 0 : H];
    },
    0.1,
    "Ottosson OKLab formulas",
  );
  table("oklab-to-rgb", (c) => `oklab(${oklab(c).join(" ")})`, sameRgb, 1, "Ottosson round trip");
  table("oklch-to-rgb", (c) => `oklch(${lch(oklab(c)).join(" ")})`, sameRgb, 1, "Ottosson round trip");
  table("srgb-to-linear-rgb", rgbText, linRgb, 0.00001, "IEC 61966-2-1 curve");
  table("linear-rgb-to-srgb", (c) => linRgb(c).join(" "), sameRgb, 0, "IEC 61966-2-1 round trip");
  const M_P3 = [
    [2.493496911941425, -0.9313836179191239, -0.40271078445071684],
    [-0.8294889695615747, 1.7626640603183463, 0.023624685841943577],
    [0.03584583024378447, -0.07617238926804182, 0.9568845240076872],
  ];
  const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  const p3 = (c: RGB) => mul(M_P3, xyz65(c)).map(gam);
  table("srgb-to-display-p3", rgbText, p3, 0.0001, "CSS Color 4 P3 matrix");
  table("display-p3-to-srgb", (c) => p3(c).join(" "), sameRgb, 0, "CSS Color 4 P3 round trip");
  const yuv = (c: RGB) => {
    const [r, g, b] = c.map((v) => v / 255);
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    return [y, 0.492 * (b - y), 0.877 * (r - y)];
  };
  table("rgb-to-yuv", rgbText, yuv, 0.002, "BT.601 YUV");
  table("yuv-to-rgb", (c) => yuv(c).join(" "), sameRgb, 1, "BT.601 round trip");
  const ycc = (c: RGB) => {
    const [r, g, b] = c;
    return [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, 128 + 0.5 * r - 0.418688 * g - 0.081312 * b];
  };
  table("rgb-to-ycbcr", rgbText, ycc, 0.02, "JFIF full-range YCbCr");
  table("ycbcr-to-rgb", (c) => ycc(c).join(" "), sameRgb, 1, "JFIF round trip");
  const hsi = (c: RGB) => {
    const [r, g, b] = c.map((v) => v / 255);
    const i = (r + g + b) / 3;
    const s = i ? 1 - Math.min(r, g, b) / i : 0;
    const th = (Math.acos((0.5 * (r - g + (r - b))) / (Math.sqrt((r - g) ** 2 + (r - b) * (g - b)) || 1)) * 180) / Math.PI;
    return [cc.rgb.hsl.raw(...c)[0], s * 100, i * 100];
  };
  // Hue is the hexagonal (HSL) hue, the convention this tool uses.
  table("rgb-to-hsi", rgbText, hsi, 0.6, "Gonzalez & Woods HSI");
  table("hsi-to-rgb", (c) => hsi(c).join(" "), sameRgb, 2, "Gonzalez & Woods round trip");

  kat(C, "hex-to-rgb", "splitting of mixed separators", async () => {
    expect(await lines("hex-to-rgb", "ff0000, 00ff00; rebeccapurple\n#abc.")).toEqual([
      "rgb(255, 0, 0)",
      "rgb(0, 255, 0)",
      "rgb(102, 51, 153)",
      "rgb(170, 187, 204)",
    ]);
  });
  kat(C, "color-name-to-hex", "color-name table", async () => {
    const all = Object.entries(names as Record<string, RGB>);
    expect(await lines("color-name-to-hex", all.map(([n]) => n).join("\n"))).toEqual(all.map(([, v]) => hex(v)));
    await expect(T("color-name-to-hex", { input: "notacolour" })).rejects.toThrow();
  });
  kat(C, "css-color-converter", "color-convert", async () => {
    expect(await lines("css-color-converter", "rebeccapurple\nhsl(210 50% 40% / 0.8)\n#abc", { to: "rgb" })).toEqual([
      "rgb(102, 51, 153)",
      "rgba(51, 102, 153, 0.8)",
      "rgb(170, 187, 204)",
    ]);
    await expect(T("css-color-converter", { input: "#12", to: "rgb" })).rejects.toThrow();
  });
  kat(C, "bulk-color-converter", "color-convert", async () => {
    expect(await lines("bulk-color-converter", "#1e90ff\nbad\n#f80", { to: "hex", onInvalid: "skip" })).toEqual(["#1e90ff", "#ff8800"]);
    await expect(T("bulk-color-converter", { input: "bad", to: "hex" })).rejects.toThrow();
  });
  kat(C, "color-space-converter", "CSS Color 4 / Ottosson", async () => {
    near(nums((await lines("color-space-converter", "#1e90ff", { from: "hex", to: "oklab" }))[0]), oklab([30, 144, 255]), 0.0006, "oklab");
  });
});

describe("pickers", () => {
  const want: RGB = [30, 144, 255];
  const pick = (slug: string, o: Record<string, unknown>, rgb: RGB) =>
    kat(C, slug, "color-convert", async () => {
      const r = await T(slug, o);
      expect(r.hex.slice(0, 7)).toBe(hex(rgb));
      near(nums(r.formats.rgb).slice(0, 3), rgb, 0, "rgb");
      near(nums(r.formats.hsl).slice(0, 3), cc.rgb.hsl.raw(...rgb), 0.3, "hsl");
      near(nums(r.formats.hsv).slice(0, 3), cc.rgb.hsv.raw(...rgb), 0.3, "hsv");
    });
  pick("color-picker", { color: "#1e90ff" }, want);
  pick("advanced-color-picker", { color: "dodgerblue" }, want);
  pick("hex-color-picker", { hex: "#1e90ff" }, want);
  pick("rgb-color-picker", { red: 30, green: 144, blue: 255 }, want);
  pick("rgba-color-picker", { red: 30, green: 144, blue: 255, alpha: 0.5 }, want);
  pick("hsl-color-picker", { hue: 210, saturation: 100, lightness: 50 }, [0, 128, 255]);
  pick("hsla-color-picker", { hue: 210, saturation: 100, lightness: 50, alpha: 0.5 }, [0, 128, 255]);
  pick("hsv-color-picker", { hue: 120, saturation: 50, value: 100 }, [128, 255, 128]);
  pick("cmyk-color-picker", { cyan: 0, magenta: 100, yellow: 100, black: 0 }, [255, 0, 0]);
});

describe("contrast", () => {
  const PAIRS: [RGB, RGB][] = [
    [
      [0, 0, 0],
      [255, 255, 255],
    ],
    [
      [30, 58, 138],
      [255, 255, 255],
    ],
    [
      [118, 118, 118],
      [255, 255, 255],
    ],
    [
      [119, 119, 119],
      [255, 255, 255],
    ],
    [
      [255, 0, 0],
      [0, 0, 255],
    ],
    [
      [148, 148, 148],
      [255, 255, 255],
    ],
  ];
  for (const slug of [
    "wcag-color-contrast-checker",
    "wcag-aa-contrast-checker",
    "wcag-aaa-contrast-checker",
    "ui-component-contrast-checker",
    "text-and-background-contrast-checker",
  ])
    kat(C, slug, "WCAG 2.x formula", async () => {
      const [fg, bg] = slug.startsWith("text-and") ? ["text", "background"] : ["foreground", "background"];
      for (const [a, b] of PAIRS) {
        const r = await T(slug, { [fg]: hex(a), [bg]: hex(b) });
        const k = ratio(a, b);
        expect(Math.abs(r.contrastRatio - k), hex(a)).toBeLessThanOrEqual(0.01);
        expect(r.wcag).toMatchObject({ normalAA: k >= 4.5, normalAAA: k >= 7, largeAA: k >= 3, largeAAA: k >= 4.5, uiAA: k >= 3 });
      }
    });
  kat(C, "color-contrast-ratio-calculator", "WCAG 2.x formula", async () => {
    for (const [a, b] of PAIRS)
      expect(
        Math.abs((await T("color-contrast-ratio-calculator", { colorA: hex(a), colorB: hex(b) })).contrastRatio - ratio(a, b)),
      ).toBeLessThanOrEqual(0.01);
  });
  kat(C, "relative-luminance-calculator", "WCAG 2.x formula", async () => {
    const r = await T("relative-luminance-calculator", { colors: RGBS.map(hex).join("\n") });
    RGBS.forEach((c, i) => expect(Math.abs(r.results[i].relativeLuminance - lum(c))).toBeLessThanOrEqual(0.0001));
  });
  kat(C, "color-luminance-calculator", "WCAG 2.x formula", async () => {
    const r = await T("color-luminance-calculator", { colors: RGBS.map(hex).join("\n") });
    RGBS.forEach((c, i) => expect(Math.abs(r.results[i].wcagRelativeLuminance - lum(c))).toBeLessThanOrEqual(0.0001));
  });
  kat(C, "color-contrast-fixer", "WCAG 2.x formula on the fixed colour", async () => {
    for (const target of ["3", "4.5", "7"]) {
      const r = await T("color-contrast-fixer", { foreground: "#60a5fa", background: "#ffffff", target });
      expect(ratio(cc.hex.rgb(r.after.foreground) as RGB, [255, 255, 255])).toBeGreaterThanOrEqual(Number(target) - 0.01);
    }
  });
  kat(C, "color-contrast-matrix-checker", "WCAG 2.x formula", async () => {
    const list: RGB[] = [
      [17, 24, 39],
      [37, 99, 235],
      [255, 255, 255],
    ];
    const r = await T("color-contrast-matrix-checker", { colors: list.map(hex).join("\n") });
    expect(r.pairCount).toBe(6);
    for (const p of r.pairs) expect(Math.abs(p.ratio - ratio(cc.hex.rgb(p.fg) as RGB, cc.hex.rgb(p.bg) as RGB))).toBeLessThanOrEqual(0.01);
    expect(r.passingAA).toBe(r.pairs.filter((p: any) => p.ratio >= 4.5).length);
  });
  kat(C, "apca-contrast-calculator", "APCA-W3 published examples", async () => {
    // Reference values from the APCA-W3 README.
    for (const [text, background, lc] of [
      ["#888888", "#ffffff", 63.056],
      ["#ffffff", "#888888", -68.541],
      ["#000000", "#aaaaaa", 58.146],
      ["#aaaaaa", "#000000", -56.241],
    ] as const)
      expect(Math.abs((await T("apca-contrast-calculator", { text, background })).apcaLc - lc), text).toBeLessThanOrEqual(0.1);
  });
});

describe("difference and nearest", () => {
  const A: RGB = [30, 144, 255],
    B: RGB = [37, 99, 235];
  const l1 = labOf(xyz65(A), D65),
    l2 = labOf(xyz65(B), D65);
  const de76 = Math.hypot(l1[0] - l2[0], l1[1] - l2[1], l1[2] - l2[2]);
  const C1 = Math.hypot(l1[1], l1[2]),
    C2 = Math.hypot(l2[1], l2[2]);
  const dC = C1 - C2,
    dH2 = (l1[1] - l2[1]) ** 2 + (l1[2] - l2[2]) ** 2 - dC * dC;
  const de94 = Math.sqrt((l1[0] - l2[0]) ** 2 + (dC / (1 + 0.045 * C1)) ** 2 + dH2 / (1 + 0.015 * C1) ** 2);
  const inp = { colorA: hex(A), colorB: hex(B) };
  kat(C, "delta-e-cie76-calculator", "CIE76 formula", async () =>
    expect(Math.abs((await T("delta-e-cie76-calculator", inp)).deltaE - de76)).toBeLessThan(0.01),
  );
  kat(C, "delta-e-cie94-calculator", "CIE94 formula", async () =>
    expect(Math.abs((await T("delta-e-cie94-calculator", inp)).deltaE - de94)).toBeLessThan(0.01),
  );
  for (const slug of ["delta-e-ciede2000-calculator", "color-difference-calculator"])
    kat(C, slug, "Sharma CIEDE2000 test data (pairs 1, 7, 17)", async () => {
      for (const [a, b, want] of [
        ["lab(50 2.6772 -79.7751)", "lab(50 0 -82.7485)", 2.0425],
        ["lab(50 0 0)", "lab(50 -1 2)", 2.3669],
        ["lab(50 2.5 0)", "lab(73 25 -18)", 27.1492],
      ] as const) {
        const r = await T(slug, { colorA: a, colorB: b, whitePoint: "d50" });
        const got = r.deltaE ?? r.deltaE2000;
        expect(Math.abs(got - want), `${a} ${b}: ${got}`).toBeLessThan(0.001);
      }
    });
  kat(C, "nearest-css-color-finder", "brute force over color-name", async () => {
    const r = await T("nearest-css-color-finder", { color: "#2563eb", count: 1 });
    const d = (v: RGB) => Math.hypot(v[0] - 37, v[1] - 99, v[2] - 235);
    const best = Object.entries(names as Record<string, RGB>).sort((a, b) => d(a[1]) - d(b[1]))[0];
    expect([r.nearest[0].name, r.exactMatch]).toEqual([best[0], null]);
    expect((await T("nearest-css-color-finder", { color: "#663399" })).nearest[0].name).toBe("rebeccapurple");
  });
  kat(C, "hex-to-nearest-color-name", "color-name exact matches", async () => {
    const r = await T("hex-to-nearest-color-name", { input: "#663399\n#ff6347" });
    expect(r.results.map((x: any) => [x.exact, x.nearest[0].name])).toEqual([
      [true, "rebeccapurple"],
      [true, "tomato"],
    ]);
  });
});

describe("mixing, compositing and adjustment", () => {
  const S: RGB = [255, 127, 80],
    D: RGB = [30, 144, 255];
  const per = (f: (s: number, d: number) => number) => S.map((v, i) => Math.round(255 * f(v / 255, D[i] / 255))) as RGB;
  const BLEND: Record<string, (s: number, b: number) => number> = {
    normal: (s) => s,
    multiply: (s, b) => s * b,
    screen: (s, b) => s + b - s * b,
    overlay: (s, b) => (b <= 0.5 ? 2 * s * b : 1 - 2 * (1 - s) * (1 - b)),
    darken: Math.min,
    lighten: Math.max,
    "color-dodge": (s, b) => (b === 0 ? 0 : s === 1 ? 1 : Math.min(1, b / (1 - s))),
    "color-burn": (s, b) => (b === 1 ? 1 : s === 0 ? 0 : 1 - Math.min(1, (1 - b) / s)),
    "hard-light": (s, b) => (s <= 0.5 ? 2 * s * b : 1 - 2 * (1 - s) * (1 - b)),
    "soft-light": (s, b) =>
      s <= 0.5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * ((b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b),
    difference: (s, b) => Math.abs(b - s),
    exclusion: (s, b) => b + s - 2 * b * s,
  };
  kat(C, "color-blender", "W3C Compositing and Blending formulas", async () => {
    for (const [mode, f] of Object.entries(BLEND))
      expect((await T("color-blender", { source: hex(S), backdrop: hex(D), mode })).result, mode).toBe(hex(per(f)));
  });
  kat(C, "color-blend-mode-simulator", "W3C Compositing and Blending formulas", async () => {
    const r = await T("color-blend-mode-simulator", { source: hex(S), backdrop: hex(D) });
    for (const m of r.modes) if (BLEND[m.mode]) expect(m.hex, m.mode).toBe(hex(per(BLEND[m.mode])));
  });
  const over = (a: number) => (s: number, d: number) => s * a + d * (1 - a);
  kat(C, "alpha-compositing-calculator", "Porter-Duff over", async () => {
    for (const a of [0, 25, 50, 100])
      expect((await T("alpha-compositing-calculator", { foreground: hex(S), background: hex(D), foregroundAlpha: a })).result).toBe(
        hex(per(over(a / 100))),
      );
  });
  kat(C, "color-overlay-calculator", "Porter-Duff over", async () => {
    expect((await T("color-overlay-calculator", { base: hex(D), overlayColor: hex(S), opacity: 40 })).result).toBe(hex(per(over(0.4))));
  });
  kat(C, "alpha-channel-calculator", "hand", async () => {
    expect(await T("alpha-channel-calculator", { value: 50, unit: "percent" })).toMatchObject({
      alphaFraction: 0.5,
      alphaByte: 128,
      alphaHexByte: "80",
    });
    expect(await T("alpha-channel-calculator", { value: 51, unit: "byte" })).toMatchObject({ alphaFraction: 0.2, alphaHexByte: "33" });
  });
  kat(C, "rgb-color-mixer", "average in sRGB and linear light", async () => {
    const r = await T("rgb-color-mixer", { colorA: "#ff0000", colorB: "#00ff00" });
    const half = Math.round(255 * (1.055 * 0.5 ** (1 / 2.4) - 0.055));
    expect([r.gammaEncodedSrgb.result, r.linearLight.result]).toEqual(["#808000", hex([half, half, 0])]);
  });
  kat(C, "color-mixer", "OKLab midpoint", async () => {
    const r = await T("color-mixer", { colorA: "#ff0000", colorB: "#0000ff" });
    const mid = oklab([255, 0, 0]).map((v, i) => (v + oklab([0, 0, 255])[i]) / 2);
    near(oklab(cc.hex.rgb(r.hex) as RGB), mid, 0.004, "mix");
  });
  kat(C, "multi-color-mixer", "OKLab mean", async () => {
    const list: RGB[] = [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
    ];
    const r = await T("multi-color-mixer", { colors: list.map(hex).join("\n") });
    near(
      oklab(cc.hex.rgb(r.hex) as RGB),
      [0, 1, 2].map((i) => list.reduce((s, c) => s + oklab(c)[i], 0) / 3),
      0.004,
      "mean",
    );
  });
  kat(C, "color-inverter", "255 - channel", async () => {
    const r = await T("color-inverter", { colors: RGBS.map(hex).join("\n"), amount: 100 });
    expect(r.results.map((x: any) => x.hex)).toEqual(RGBS.map((c) => hex(c.map((v) => 255 - v) as RGB)));
  });
  kat(C, "grayscale-color-converter", "relative luminance", async () => {
    const r = await T("grayscale-color-converter", { colors: RGBS.map(hex).join("\n") });
    RGBS.forEach((c, i) => {
      const g = Math.round(255 * (lum(c) <= 0.0031308 ? 12.92 * lum(c) : 1.055 * lum(c) ** (1 / 2.4) - 0.055));
      near(cc.hex.rgb(r.results[i].hex), [g, g, g], 1, hex(c));
    });
  });
  kat(C, "css-color-mix-generator", "OKLCH interpolation", async () => {
    const r = await T("css-color-mix-generator", { colorA: "#000000", colorB: "#ffffff", percentA: 50, space: "srgb" });
    expect([r.computedHex, r.cssExpression]).toEqual(["#808080", "color-mix(in srgb, #000000 50%, #ffffff)"]);
  });
  for (const [slug, dir] of [
    ["color-shade-generator", -1],
    ["color-tint-generator", 1],
  ] as const)
    kat(C, slug, "monotonic lightness", async () => {
      const r = await T(slug, { color: "#1e90ff", steps: 6 });
      expect(r.values).toHaveLength(6);
      const ls = ["#1e90ff", ...r.values].map((h: string) => oklab(cc.hex.rgb(h) as RGB)[0]);
      for (let i = 1; i < ls.length; i += 1) expect((ls[i] - ls[i - 1]) * dir, String(ls)).toBeGreaterThan(0);
    });
});

describe("harmonies and analysis", () => {
  const rot = (d: number) => {
    const [h, s, l] = cc.rgb.hsl.raw(30, 144, 255);
    const [r, g, b] = cc.hsl.rgb.raw((h + d + 360) % 360, s, l);
    return hex([Math.round(r), Math.round(g), Math.round(b)]);
  };
  for (const [slug, offs] of [
    ["complementary-color-palette-generator", [180]],
    ["analogous-color-palette-generator", [-30, 30]],
    ["split-complementary-color-palette-generator", [150, 210]],
    ["triadic-color-palette-generator", [120, 240]],
    ["tetradic-color-palette-generator", [60, 180, 240]],
    ["square-color-palette-generator", [90, 180, 270]],
  ] as const)
    kat(C, slug, "HSL hue rotation via color-convert", async () => {
      const r = await T(slug, { color: "#1e90ff" });
      const have = r.swatches.map((s: any) => cc.hex.rgb(s.hex.slice(0, 7)) as RGB);
      for (const d of [0, ...offs]) {
        const w = cc.hex.rgb(rot(d)) as RGB;
        expect(
          have.some((h: RGB) => h.every((v, i) => Math.abs(v - w[i]) <= 1)),
          `${slug} ${d} ${rot(d)} in ${r.swatches.map((s: any) => s.hex)}`,
        ).toBe(true);
      }
    });
  kat(C, "color-harmony-generator", "HSL hue rotation via color-convert", async () => {
    expect(
      (await T("color-harmony-generator", { color: "#1e90ff", scheme: "triadic" })).swatches.map((s: any) => s.hex.slice(0, 7)),
    ).toEqual([rot(0), rot(120), rot(240)]);
  });
  kat(C, "color-temperature-calculator", "McCamy of the D65 white; saturated colours have none", async () => {
    const r = await T("color-temperature-calculator", { colors: "#ffffff\n#1e90ff" });
    expect(Math.abs(r.results[0].approximateCctKelvin - 6504)).toBeLessThan(10);
    expect(r.results[1].approximateCctKelvin).toBeNull();
  });
  kat(C, "css-color-validator", "hand", async () => {
    const r = await T("css-color-validator", { colors: "#1e90ff\n#12\nrgb(30 144 255 / 0.5)\nred\nrgb(\nhsl(210 50% 40%)" });
    expect(r.results.map((x: any) => x.valid)).toEqual([true, false, true, true, false, true]);
  });
  kat(C, "svg-color-extractor", "hand count", async () => {
    const r = await T("svg-color-extractor", {
      svg: '<svg><rect fill="#2563eb"/><circle stroke="#10b981" fill="#2563EB"/><path style="fill: red" stroke="none" class="red" filter="url(#f)"/></svg>',
    });
    expect(r.colors).toEqual([
      { hex: "#2563eb", count: 2 },
      { hex: "#10b981", count: 1 },
      { hex: "#ff0000", count: 1 },
    ]);
  });
});
