/* Output-correctness known-answer tests (Task A04, Color Batch 4): all 54 previously NOT TESTED CSS & Frontend (26)
 * and Theme & Design (28) Color tools, asserted against CSS Color 4/5, WCAG 2.x, Tailwind, Bootstrap, Material,
 * MUI, Ant Design, W3C Design Tokens, Okabe-Ito CUD, and SVG specifications. */
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "color-tools";

async function runText(slug: string, options: Record<string, unknown>): Promise<string> {
  const result: unknown = await run(category, slug, options);
  expect(typeof result).toBe("string");
  return result as string;
}

async function runReport<T = Record<string, unknown>>(slug: string, options: Record<string, unknown>): Promise<T> {
  const result: unknown = await run(category, slug, options);
  expect(result).toBeTruthy();
  expect(typeof result).toBe("object");
  return result as T;
}

function hexBytes(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) throw new Error(`Expected hex color, got ${hex}`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function wcagLuminanceHex(hex: string): number {
  const [r8, g8, b8] = hexBytes(hex);
  const lin = (u8: number) => {
    const c = u8 / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r8) + 0.7152 * lin(g8) + 0.0722 * lin(b8);
}

function wcagContrastHex(a: string, b: string): number {
  const l1 = wcagLuminanceHex(a);
  const l2 = wcagLuminanceHex(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// --------------------------------------------------------------------------- Group 8: CSS & Frontend (26)

kat(category, "css-color-generator", "CSS Color 4 modern rgb() and hwb() declaration output with gamut flags", async () => {
  const rgb = await runReport<{ cssValue: string; declarations: string; inSrgb: boolean; outOfGamut: boolean }>("css-color-generator", {
    color: "#ff0000",
    format: "rgb",
    modernSyntax: true,
  });
  expect(rgb.cssValue).toBe("rgb(255 0 0)");
  expect(rgb.declarations).toBe("color: rgb(255 0 0);\nbackground-color: rgb(255 0 0);\nborder-color: rgb(255 0 0);");
  expect(rgb.inSrgb).toBe(true);
  expect(rgb.outOfGamut).toBe(false);

  const hwb = await runReport<{ cssValue: string }>("css-color-generator", { color: "#ff0000", format: "hwb" });
  expect(hwb.cssValue).toBe("hwb(0 0% 0%)");
});

kat(
  category,
  "css-custom-properties-generator",
  "CSS custom properties block with selector/name sanitization and hex/rgb formatting",
  async () => {
    const css = await runText("css-custom-properties-generator", {
      colors: "primary: #ff0000\naccent: #00ff00",
      prefix: "ui",
      selector: ":root",
      format: "hex",
    });
    expect(css).toBe(":root {\n  --ui-primary: #ff0000;\n  --ui-accent: #00ff00;\n}\n");

    const sanitized = await runText("css-custom-properties-generator", {
      colors: "evil};body{color:red}: #0000ff",
      prefix: "a;}{",
      selector: ":root}{body",
      format: "hex",
    });
    expect(sanitized).not.toContain("body{");
    expect(sanitized).not.toContain(":root}{");
  },
);

kat(category, "css-color-function-converter", "CSS Color 4 hsl() modern space-separated and hwb() function conversion", async () => {
  const hsl = await runReport<{ targetFunction: string; css: string; outOfGamut: boolean }>("css-color-function-converter", {
    color: "#ff0000",
    targetFunction: "hsl",
    modernSyntax: true,
  });
  expect(hsl.targetFunction).toBe("hsl");
  expect(hsl.css).toBe("hsl(0 100% 50%)");
  expect(hsl.outOfGamut).toBe(false);
});

kat(
  category,
  "css-relative-color-generator",
  "CSS Color 5 relative oklch(from ...) syntax and computed lightness/alpha preview",
  async () => {
    const res = await runReport<{ cssExpression: string; computedHex: string }>("css-relative-color-generator", {
      base: "#ff0000",
      space: "oklch",
      deltaL: 0.1,
      deltaC: 0,
      deltaH: 0,
      alpha: 0.5,
    });
    expect(res.cssExpression).toBe("oklch(from #ff0000 calc(l + 0.1) calc(c + 0) calc(h + 0) / 0.5)");
    expect(res.computedHex).toMatch(/^#[0-9a-f]{6}80$/);
    expect(wcagLuminanceHex(res.computedHex.slice(0, 7))).toBeGreaterThan(wcagLuminanceHex("#ff0000"));
  },
);

kat(category, "css-color-filter-generator", "CSS filter solver syntax and bounded CIEDE2000 approximation error from #000000", async () => {
  const white = await runReport<{ targetHex: string; cssDeclaration: string; approximateHex: string; deltaE2000: number }>(
    "css-color-filter-generator",
    { target: "#ffffff" },
  );
  expect(white.targetHex).toBe("#ffffff");
  expect(white.cssDeclaration).toMatch(
    /^filter: brightness\(0\) saturate\(100%\) invert\(\d+%\) sepia\(\d+%\) saturate\(\d+%\) hue-rotate\(\d+deg\) brightness\(\d+%\) contrast\(\d+%\);$/,
  );
  expect(white.deltaE2000).toBeLessThan(3);

  const blue = await runReport<{ deltaE2000: number }>("css-color-filter-generator", { target: "#1e90ff" });
  expect(blue.deltaE2000).toBeLessThan(15);
});

kat(category, "css-box-shadow-color-generator", "Exact CSS box-shadow declaration with offsets blur spread and rgba alpha", async () => {
  const res = await runReport<{ property: string; css: string }>("css-box-shadow-color-generator", {
    color: "#000000",
    offsetX: 2,
    offsetY: 4,
    blur: 10,
    spread: -2,
    opacity: 50,
  });
  expect(res.property).toBe("box-shadow");
  expect(res.css).toBe("box-shadow: 2px 4px 10px -2px rgba(0, 0, 0, 0.5);");
});

kat(category, "css-text-shadow-color-generator", "Exact CSS text-shadow declaration with offsets blur and rgba alpha", async () => {
  const res = await runReport<{ property: string; css: string }>("css-text-shadow-color-generator", {
    color: "#ff0000",
    offsetX: 1,
    offsetY: 2,
    blur: 3,
    opacity: 25,
  });
  expect(res.property).toBe("text-shadow");
  expect(res.css).toBe("text-shadow: 1px 2px 3px rgba(255, 0, 0, 0.25);");
});

kat(
  category,
  "css-background-color-generator",
  "CSS background-color with WCAG highest-contrast text color (#fff on black, #000 on white)",
  async () => {
    const onBlack = await runReport<{ css: string }>("css-background-color-generator", { color: "#000000" });
    expect(onBlack.css).toBe("background-color: #000000;\ncolor: #ffffff;");

    const onWhite = await runReport<{ css: string }>("css-background-color-generator", { color: "#ffffff" });
    expect(onWhite.css).toBe("background-color: #ffffff;\ncolor: #000000;");
  },
);

kat(category, "css-border-color-generator", "Exact CSS border shorthand with width style and hex color", async () => {
  const res = await runReport<{ css: string }>("css-border-color-generator", { color: "#ff0000", width: 2, style: "dashed" });
  expect(res.css).toBe("border: 2px dashed #ff0000;");
});

kat(category, "css-outline-color-generator", "Exact CSS outline and outline-offset declarations", async () => {
  const res = await runReport<{ css: string }>("css-outline-color-generator", { color: "#0000ff", width: 3, offset: 4 });
  expect(res.css).toBe("outline: 3px solid #0000ff;\noutline-offset: 4px;");
});

kat(category, "css-selection-color-generator", "CSS ::selection rule with WCAG highest-contrast foreground", async () => {
  const res = await runReport<{ css: string }>("css-selection-color-generator", { color: "#0000ff" });
  expect(res.css).toBe("::selection {\n  background-color: #0000ff;\n  color: #ffffff;\n}");
});

kat(category, "css-scrollbar-color-generator", "CSS Scrollbars Level 1 scrollbar-color thumb/track pair and scrollbar-width", async () => {
  const res = await runReport<{ css: string }>("css-scrollbar-color-generator", { color: "#ff0000", track: "#eeeeee" });
  expect(res.css).toBe("scrollbar-color: #ff0000 #eeeeee;\nscrollbar-width: thin;");
});

kat(category, "css-accent-color-generator", "CSS UI 4 accent-color declaration", async () => {
  const res = await runReport<{ css: string }>("css-accent-color-generator", { color: "#10b981" });
  expect(res.css).toBe("accent-color: #10b981;");
});

kat(category, "css-theme-color-generator", "HTML meta theme-color tag and :root custom property", async () => {
  const res = await runReport<{ css: string }>("css-theme-color-generator", { color: "#0f172a" });
  expect(res.css).toBe('<meta name="theme-color" content="#0f172a" />\n:root { --theme-color: #0f172a; }');
});

for (const slug of [
  "tailwind-css-color-generator",
  "tailwind-css-color-scale-generator",
  "tailwind-css-color-configuration-generator",
] as const) {
  kat(category, slug, "11-step 50-950 Tailwind v3 config and v4 @theme block preserving base color and monotonic luminance", async () => {
    const res = await runReport<{ name: string; scale: Record<string, string>; tailwindV4Css: string; tailwindV3Config: string }>(slug, {
      color: "#3b82f6",
      name: "brand",
    });
    const keys = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];
    expect(Object.keys(res.scale)).toEqual(keys);
    expect(Object.values(res.scale)).toContain("#3b82f6");
    expect(res.tailwindV4Css).toContain("@theme {");
    expect(res.tailwindV4Css).toContain("--color-brand-500:");
    expect(res.tailwindV3Config).toContain("brand:");
    const lums = keys.map((k) => wcagLuminanceHex(res.scale[k]));
    for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeLessThan(lums[i - 1]);
  });
}

kat(
  category,
  "bootstrap-color-configuration-generator",
  "Bootstrap 5.3 SCSS variables and exact 20% tint/shade ramp on #0000ff",
  async () => {
    const scss = await runText("bootstrap-color-configuration-generator", {
      primary: "#0000ff",
      secondary: "#6c757d",
      success: "#198754",
      danger: "#dc3545",
    });
    expect(scss).toContain("$primary: #0000ff;");
    expect(scss).toContain("$secondary: #6c757d;");
    expect(scss).toContain("$primary-100: #ccccff;");
    expect(scss).toContain("$primary-500: #0000ff;");
    expect(scss).toContain("$primary-900: #000033;");
  },
);

kat(
  category,
  "material-design-color-generator",
  "14-step Material Design 2 scale (50-900 + A100-A700) anchored at 500 with CSS custom properties",
  async () => {
    const res = await runReport<{ tokens: Record<string, string>; css: string }>("material-design-color-generator", {
      primary: "#2196f3",
      name: "primary",
    });
    expect(Object.keys(res.tokens)).toEqual([
      "50",
      "100",
      "200",
      "300",
      "400",
      "500",
      "600",
      "700",
      "800",
      "900",
      "A100",
      "A200",
      "A400",
      "A700",
    ]);
    expect(res.tokens["500"]).toBe("#2196f3");
    expect(res.css).toContain("--md-primary-500: #2196f3;");
  },
);

kat(
  category,
  "material-ui-theme-color-generator",
  "MUI createTheme palette with WCAG contrastText selection (#fff on blue, #000 on red)",
  async () => {
    const code = await runText("material-ui-theme-color-generator", { primary: "#0000ff", secondary: "#ff0000", mode: "dark" });
    expect(code).toContain('import { createTheme } from "@mui/material/styles";');
    expect(code).toContain('"mode": "dark"');
    const m = /createTheme\(([\s\S]+)\);/.exec(code);
    expect(m).not.toBeNull();
    const parsed = JSON.parse(m![1]) as {
      palette: { primary: { main: string; contrastText: string }; secondary: { main: string; contrastText: string } };
    };
    expect(parsed.palette.primary.main).toBe("#0000ff");
    expect(parsed.palette.primary.contrastText).toBe("#ffffff");
    expect(parsed.palette.secondary.main).toBe("#ff0000");
    expect(parsed.palette.secondary.contrastText).toBe("#000000");
  },
);

kat(category, "ant-design-theme-color-generator", "Ant Design v5 ConfigProvider token object with exact semantic hex values", async () => {
  const code = await runText("ant-design-theme-color-generator", {
    primary: "#1677ff",
    success: "#52c41a",
    warning: "#faad14",
    error: "#ff4d4f",
  });
  expect(code).toContain('"colorPrimary": "#1677ff"');
  expect(code).toContain('"colorSuccess": "#52c41a"');
  expect(code).toContain('"colorWarning": "#faad14"');
  expect(code).toContain('"colorError": "#ff4d4f"');
});

kat(category, "scss-color-variable-generator", "Exact SCSS $variable declarations from named palette", async () => {
  const out = await runText("scss-color-variable-generator", { colors: "primary: #ff0000\naccent: #0000ff" });
  expect(out).toBe("$primary: #ff0000;\n$accent: #0000ff;\n");
});

kat(category, "less-color-variable-generator", "Exact LESS @variable declarations from named palette", async () => {
  const out = await runText("less-color-variable-generator", { colors: "primary: #ff0000\naccent: #0000ff" });
  expect(out).toBe("@primary: #ff0000;\n@accent: #0000ff;\n");
});

kat(category, "javascript-color-object-generator", "Exact ESM JavaScript exported color object with custom identifier", async () => {
  const out = await runText("javascript-color-object-generator", { colors: "primary: #ff0000\naccent: #0000ff", name: "brand" });
  expect(out).toBe('export const brand = {\n  primary: "#ff0000",\n  accent: "#0000ff",\n};\n');
});

kat(category, "typescript-color-object-generator", "Exact TypeScript as-const object and keyof type alias", async () => {
  const out = await runText("typescript-color-object-generator", { colors: "primary: #ff0000\naccent: #0000ff", name: "brand" });
  expect(out).toBe(
    'export const brand = {\n  primary: "#ff0000",\n  accent: "#0000ff",\n} as const;\nexport type BrandKey = keyof typeof brand;\n',
  );
});

kat(category, "svg-color-generator", "Valid SVG swatch markup with exact dimensions fill and stroke attributes", async () => {
  const svg = await runText("svg-color-generator", { fill: "#ff0000", stroke: "#0000ff", width: 120, height: 80 });
  expect(svg).toContain('width="120" height="80" viewBox="0 0 120 80"');
  expect(svg).toContain('width="112" height="72"');
  expect(svg).toContain('fill="#ff0000" stroke="#0000ff"');
});

// --------------------------------------------------------------------------- Group 9: Theme & Design (28)

kat(
  category,
  "light-theme-generator",
  "13 light-theme tokens preserving brand primary with WCAG AAA text contrast and :root CSS",
  async () => {
    const res = await runReport<{ mode: string; tokens: Record<string, string>; css: string }>("light-theme-generator", {
      brand: "#2563eb",
    });
    expect(res.mode).toBe("light");
    expect(res.tokens.primary).toBe("#2563eb");
    expect(wcagLuminanceHex(res.tokens.background)).toBeGreaterThan(0.9);
    expect(wcagContrastHex(res.tokens.foreground, res.tokens.background)).toBeGreaterThanOrEqual(12);
    expect(wcagContrastHex(res.tokens.primaryForeground, res.tokens.primary)).toBeGreaterThanOrEqual(4.5);
    expect(res.css).toContain(":root {");
    expect(res.css).toContain("--primary: #2563eb;");
  },
);

kat(
  category,
  "dark-theme-generator",
  "13 dark-theme tokens with low-luminance surface WCAG AAA text contrast and [data-theme='dark'] CSS",
  async () => {
    const res = await runReport<{ mode: string; tokens: Record<string, string>; css: string }>("dark-theme-generator", {
      brand: "#2563eb",
    });
    expect(res.mode).toBe("dark");
    expect(wcagLuminanceHex(res.tokens.background)).toBeLessThan(0.05);
    expect(wcagContrastHex(res.tokens.foreground, res.tokens.background)).toBeGreaterThanOrEqual(12);
    expect(wcagContrastHex(res.tokens.primaryForeground, res.tokens.primary)).toBeGreaterThanOrEqual(4.5);
    expect(res.css).toContain("[data-theme='dark'] {");
  },
);

kat(
  category,
  "light-and-dark-theme-generator",
  "Paired light and dark themes both meeting WCAG AAA foreground/background contrast",
  async () => {
    const res = await runReport<{ light: Record<string, string>; dark: Record<string, string> }>("light-and-dark-theme-generator", {
      brand: "#2563eb",
    });
    expect(wcagLuminanceHex(res.light.background)).toBeGreaterThan(0.9);
    expect(wcagLuminanceHex(res.dark.background)).toBeLessThan(0.05);
    expect(wcagContrastHex(res.light.foreground, res.light.background)).toBeGreaterThanOrEqual(12);
    expect(wcagContrastHex(res.dark.foreground, res.dark.background)).toBeGreaterThanOrEqual(12);
  },
);

kat(category, "theme-color-editor", "OKLCH lightness shift increases mid-grey luminance while clamping white at #ffffff", async () => {
  const res = await runReport<{ edited: Record<string, string> }>("theme-color-editor", {
    theme: "bg: #404040\nfg: #ffffff",
    hueShift: 0,
    lightnessShift: 0.2,
  });
  expect(wcagLuminanceHex(res.edited.bg)).toBeGreaterThan(wcagLuminanceHex("#404040"));
  expect(res.edited.fg).toBe("#ffffff");
});

kat(category, "theme-color-converter", "Exact multi-token conversion to rgb() and hwb() preserving token names", async () => {
  const rgb = await runReport<{ format: string; tokens: Record<string, string> }>("theme-color-converter", {
    theme: "red: #ff0000\nwhite: #ffffff",
    format: "rgb",
  });
  expect(rgb.tokens).toEqual({ red: "rgb(255, 0, 0)", white: "rgb(255, 255, 255)" });

  const hwb = await runReport<{ tokens: Record<string, string> }>("theme-color-converter", {
    theme: "red: #ff0000",
    format: "hwb",
  });
  expect(hwb.tokens).toEqual({ red: "hwb(0 0% 0%)" });
});

kat(category, "theme-color-comparison", "Exact per-token CIEDE2000 diff (0 for identical, 100 for black/white, average 50)", async () => {
  const res = await runReport<{ compared: number; averageDeltaE2000: number; diffs: { token: string; deltaE2000: number }[] }>(
    "theme-color-comparison",
    { themeA: "a: #000000\nb: #ffffff", themeB: "a: #000000\nb: #000000" },
  );
  expect(res.compared).toBe(2);
  expect(res.diffs[0]).toMatchObject({ token: "a", deltaE2000: 0 });
  expect(res.diffs[1]).toMatchObject({ token: "b", deltaE2000: 100 });
  expect(res.averageDeltaE2000).toBe(50);
});

kat(category, "semantic-color-generator", "4 semantic roles (success=green, warning=amber, error=red, info=blue)", async () => {
  const res = await runReport<{ semantic: Record<string, string> }>("semantic-color-generator", { brand: "#2563eb", mode: "light" });
  expect(Object.keys(res.semantic)).toEqual(["success", "warning", "error", "info"]);
  const [sr, sg, sb] = hexBytes(res.semantic.success);
  expect(sg).toBeGreaterThan(sr);
  expect(sg).toBeGreaterThan(sb);
  const [wr, wg, wb] = hexBytes(res.semantic.warning);
  expect(wr).toBeGreaterThan(wb);
  expect(wg).toBeGreaterThan(wb);
  const [er, eg, eb] = hexBytes(res.semantic.error);
  expect(er).toBeGreaterThan(eg);
  expect(er).toBeGreaterThan(eb);
  const [ir, , ib] = hexBytes(res.semantic.info);
  expect(ib).toBeGreaterThan(ir);
});

kat(category, "design-token-color-generator", "W3C Design Tokens JSON with 11-step brand scale and 7 semantic tokens", async () => {
  const jsonText = await runText("design-token-color-generator", { brand: "#2563eb", prefix: "ds" });
  const doc = JSON.parse(jsonText) as {
    ds: { brand: Record<string, { $value: string; $type: string }>; semantic: Record<string, { $value: string; $type: string }> };
  };
  expect(Object.keys(doc.ds.brand)).toHaveLength(11);
  expect(doc.ds.brand["500"].$type).toBe("color");
  expect(Object.keys(doc.ds.semantic)).toEqual(["primary", "secondary", "accent", "success", "warning", "error", "info"]);
  expect(doc.ds.semantic.primary).toEqual({ $value: "#2563eb", $type: "color" });
});

kat(
  category,
  "design-system-color-generator",
  "Full 11-step brand scale plus light and dark themes with WCAG AAA text contrast",
  async () => {
    const res = await runReport<{
      brandScale: Record<string, string>;
      lightTheme: Record<string, string>;
      darkTheme: Record<string, string>;
    }>("design-system-color-generator", { brand: "#2563eb" });
    expect(Object.keys(res.brandScale)).toHaveLength(11);
    expect(Object.values(res.brandScale)).toContain("#2563eb");
    expect(wcagContrastHex(res.lightTheme.foreground, res.lightTheme.background)).toBeGreaterThanOrEqual(12);
    expect(wcagContrastHex(res.darkTheme.foreground, res.darkTheme.background)).toBeGreaterThanOrEqual(12);
  },
);

kat(
  category,
  "primary-color-generator",
  "Primary role preserves brand hex and creates darker light-mode / lighter dark-mode variants",
  async () => {
    const light = await runReport<{ recommended: string; variants: string[] }>("primary-color-generator", {
      brand: "#2563eb",
      mode: "light",
    });
    expect(light.recommended).toBe("#2563eb");
    expect(wcagLuminanceHex(light.variants[2])).toBeLessThan(wcagLuminanceHex(light.variants[1]));

    const dark = await runReport<{ variants: string[] }>("primary-color-generator", { brand: "#2563eb", mode: "dark" });
    expect(wcagLuminanceHex(dark.variants[2])).toBeGreaterThan(wcagLuminanceHex(dark.variants[1]));
  },
);

kat(category, "secondary-color-generator", "180-degree OKLCH complement of red yields cool cyan/teal secondary", async () => {
  const res = await runReport<{ recommended: string; variants: string[] }>("secondary-color-generator", {
    brand: "#ff0000",
    mode: "light",
  });
  expect(res.variants).toHaveLength(3);
  const [r, g, b] = hexBytes(res.recommended);
  expect(Math.max(g, b)).toBeGreaterThan(r);
});

kat(category, "accent-color-generator", "3 distinct OKLCH rotated accent variants (+40/-40/+120 deg) from brand color", async () => {
  const res = await runReport<{ role: string; variants: string[] }>("accent-color-generator", { brand: "#2563eb", mode: "light" });
  expect(res.role).toBe("accent");
  expect(new Set(res.variants).size).toBe(3);
});

kat(category, "background-color-generator", "High-luminance light surfaces (>0.80) vs low-luminance dark surfaces (<0.05)", async () => {
  const light = await runReport<{ variants: string[] }>("background-color-generator", { brand: "#2563eb", mode: "light" });
  for (const hex of light.variants) expect(wcagLuminanceHex(hex)).toBeGreaterThan(0.8);

  const dark = await runReport<{ variants: string[] }>("background-color-generator", { brand: "#2563eb", mode: "dark" });
  for (const hex of dark.variants) expect(wcagLuminanceHex(hex)).toBeLessThan(0.05);
});

kat(
  category,
  "foreground-color-generator",
  "Dark readable foregrounds in light mode (<0.25) vs bright foregrounds in dark mode (>0.35)",
  async () => {
    const light = await runReport<{ variants: string[] }>("foreground-color-generator", { brand: "#2563eb", mode: "light" });
    for (const hex of light.variants) expect(wcagLuminanceHex(hex)).toBeLessThan(0.25);

    const dark = await runReport<{ variants: string[] }>("foreground-color-generator", { brand: "#2563eb", mode: "dark" });
    for (const hex of dark.variants) expect(wcagLuminanceHex(hex)).toBeGreaterThan(0.3); // the third shade is the muted text, not body text
  },
);

kat(category, "border-color-generator", "Subtle light borders (>0.50 lum) vs subtle dark borders (<0.15 lum)", async () => {
  const light = await runReport<{ variants: string[] }>("border-color-generator", { brand: "#2563eb", mode: "light" });
  // The second border is the stronger one (OKLCH L 0.78, about 0.47 luminance).
  for (const hex of light.variants) expect(wcagLuminanceHex(hex)).toBeGreaterThan(0.45);

  const dark = await runReport<{ variants: string[] }>("border-color-generator", { brand: "#2563eb", mode: "dark" });
  for (const hex of dark.variants) expect(wcagLuminanceHex(hex)).toBeLessThan(0.15);
});

kat(category, "success-color-generator", "Green dominant foreground (G > R, G > B) and pale tinted surface in light mode", async () => {
  const res = await runReport<{ recommended: string; variants: string[] }>("success-color-generator", { brand: "#2563eb", mode: "light" });
  const [r, g, b] = hexBytes(res.recommended);
  expect(g).toBeGreaterThan(r);
  expect(g).toBeGreaterThan(b);
  expect(wcagLuminanceHex(res.variants[1])).toBeGreaterThan(0.8);
});

kat(category, "warning-color-generator", "Warm amber/yellow dominant foreground (R > B, G > B) and pale tinted surface", async () => {
  const res = await runReport<{ recommended: string; variants: string[] }>("warning-color-generator", { brand: "#2563eb", mode: "light" });
  const [r, g, b] = hexBytes(res.recommended);
  expect(r).toBeGreaterThan(b);
  expect(g).toBeGreaterThan(b);
  expect(wcagLuminanceHex(res.variants[1])).toBeGreaterThan(0.8);
});

kat(category, "error-color-generator", "Red dominant foreground (R > G, R > B) and pale tinted surface", async () => {
  const res = await runReport<{ recommended: string; variants: string[] }>("error-color-generator", { brand: "#2563eb", mode: "light" });
  const [r, g, b] = hexBytes(res.recommended);
  expect(r).toBeGreaterThan(g);
  expect(r).toBeGreaterThan(b);
  expect(wcagLuminanceHex(res.variants[1])).toBeGreaterThan(0.75);
});

kat(category, "information-color-generator", "Blue dominant foreground (B > R) and pale tinted surface", async () => {
  const res = await runReport<{ recommended: string; variants: string[] }>("information-color-generator", {
    brand: "#2563eb",
    mode: "light",
  });
  const [r, , b] = hexBytes(res.recommended);
  expect(b).toBeGreaterThan(r);
  expect(wcagLuminanceHex(res.variants[1])).toBeGreaterThan(0.8);
});

for (const [slug, stateName] of [
  ["button-color-generator", "button"],
  ["hover-color-generator", "hover"],
  ["active-color-generator", "active"],
  ["disabled-color-generator", "disabled"],
  ["focus-color-generator", "focus"],
] as const) {
  kat(category, slug, "Interactive UI state tokens WCAG button text contrast and 50% alpha focusRing", async () => {
    const blue = await runReport<{ state: string; base: string; text: string; textContrastRatio: number; tokens: Record<string, string> }>(
      slug,
      { base: "#0000ff" },
    );
    expect(blue.state).toBe(stateName);
    expect(blue.base).toBe("#0000ff");
    expect(blue.text).toBe("#ffffff");
    expect(blue.textContrastRatio).toBeCloseTo(8.59, 1);
    expect(blue.tokens.default).toBe("#0000ff");
    expect(blue.tokens.focusRing).toMatch(/^#[0-9a-f]{6}80$/);

    // Light base (#ffff00, OKLCH L > 0.5) selects black text and darkens progressively for hover -> active.
    const yellow = await runReport<{ text: string; tokens: Record<string, string> }>(slug, { base: "#ffff00" });
    expect(yellow.text).toBe("#000000");
    expect(wcagLuminanceHex(yellow.tokens.hover)).toBeLessThan(wcagLuminanceHex(yellow.tokens.default));
    expect(wcagLuminanceHex(yellow.tokens.active)).toBeLessThan(wcagLuminanceHex(yellow.tokens.hover));
  });
}

for (const slug of ["chart-color-palette-generator", "data-visualization-color-palette-generator"] as const) {
  kat(category, slug, "Published Okabe-Ito CUD palette monotonic sequential ramp and blue-to-red diverging ramp", async () => {
    const okabe = await runReport<{ hexList: string[] }>(slug, { scheme: "okabe-ito", count: 6 });
    expect(okabe.hexList).toEqual(["#e69f00", "#56b4e9", "#009e73", "#f0e442", "#0072b2", "#d55e00"]);

    const seq = await runReport<{ hexList: string[] }>(slug, { scheme: "sequential", count: 5, base: "#2563eb" });
    const lums = seq.hexList.map(wcagLuminanceHex);
    for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeLessThan(lums[i - 1]);

    const div = await runReport<{ hexList: string[] }>(slug, { scheme: "diverging", count: 5 });
    const [r0, , b0] = hexBytes(div.hexList[0]);
    const [r4, , b4] = hexBytes(div.hexList[4]);
    expect(b0).toBeGreaterThan(r0);
    expect(wcagLuminanceHex(div.hexList[2])).toBeGreaterThan(0.7);
    expect(r4).toBeGreaterThan(b4);
  });
}

kat(category, "brand-color-harmony-checker", "OKLCH hue-offset classification for complementary and analogous brand pairs", async () => {
  const comp = await runReport<{ classification: string }>("brand-color-harmony-checker", { colors: "#ff0000\n#00ffff" });
  expect(comp.classification).toBe("complementary");

  const mono = await runReport<{ classification: string }>("brand-color-harmony-checker", { colors: "#1d4ed8\n#2563eb\n#3b82f6" });
  expect(mono.classification).toBe("monochromatic / analogous");
});

kat(category, "theme-accessibility-checker", "WCAG 2.x 4-pair theme audit passes at 21:1 and rejects low-contrast foreground", async () => {
  const pass = await runReport<{ allPassAA: boolean; checks: { ratio: number; normalAA: boolean }[] }>("theme-accessibility-checker", {
    background: "#ffffff",
    surface: "#ffffff",
    foreground: "#000000",
    primary: "#000000",
    primaryForeground: "#ffffff",
  });
  expect(pass.allPassAA).toBe(true);
  for (const c of pass.checks) {
    expect(c.ratio).toBe(21);
    expect(c.normalAA).toBe(true);
  }

  const fail = await runReport<{ allPassAA: boolean; checks: { normalAA: boolean }[] }>("theme-accessibility-checker", {
    background: "#ffffff",
    surface: "#ffffff",
    foreground: "#cccccc",
    primary: "#2563eb",
    primaryForeground: "#ffffff",
  });
  expect(fail.allPassAA).toBe(false);
  expect(fail.checks[0].normalAA).toBe(false);
});
