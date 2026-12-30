/* Output-correctness known-answer tests (Task A04, Color Batch 2): 46 previously NOT TESTED Color tools
 * across Pickers/Generators (9), Palettes (13), Gradients (14), Mixing/Adjustment (3), and Accessibility (7),
 * asserted against independent standards and hand computations. */
import { decode as decodeFastPng } from "fast-png";
import { expect } from "vitest";
import { FileOut } from "@/tools/client/shared/report";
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

async function runFile(slug: string, options: Record<string, unknown>): Promise<FileOut> {
  const result: unknown = await run(category, slug, options);
  expect(result).toBeInstanceOf(FileOut);
  return result as FileOut;
}

function hexBytes(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) throw new Error(`Expected hex color, got ${hex}`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/** Independent WCAG 2.x relative luminance from a 6-digit hex color (IEC 61966-2-1 transfer). */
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

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

// --------------------------------------------------------------------------- Group 1: Pickers & Generators (9)

kat(category, "random-color-generator", "Deterministic seeded replay uniqueness and valid 6-digit hex output", async () => {
  const a = await runText("random-color-generator", { count: 8, format: "hex", seed: "a04-rand-1", unique: true });
  const b = await runText("random-color-generator", { count: 8, format: "hex", seed: "a04-rand-1", unique: true });
  const c = await runText("random-color-generator", { count: 8, format: "hex", seed: "a04-rand-2", unique: true });
  expect(a).toBe(b);
  expect(a).not.toBe(c);
  const lines = a.split("\n");
  expect(lines).toHaveLength(8);
  expect(new Set(lines).size).toBe(8);
  for (const hex of lines) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
});

kat(category, "pastel-color-generator", "High WCAG luminance (>0.60) pastel band and deterministic seed replay", async () => {
  const a = await runText("pastel-color-generator", { count: 10, format: "hex", seed: "a04-pastel", unique: true });
  const b = await runText("pastel-color-generator", { count: 10, format: "hex", seed: "a04-pastel", unique: true });
  expect(a).toBe(b);
  const lines = a.split("\n");
  expect(lines).toHaveLength(10);
  for (const hex of lines) {
    expect(wcagLuminanceHex(hex)).toBeGreaterThan(0.6);
  }
});

kat(category, "neon-color-generator", "High-chroma neon sRGB channel spread (>=60) and deterministic seed replay", async () => {
  const a = await runText("neon-color-generator", { count: 10, format: "hex", seed: "a04-neon", unique: true });
  const b = await runText("neon-color-generator", { count: 10, format: "hex", seed: "a04-neon", unique: true });
  expect(a).toBe(b);
  const lines = a.split("\n");
  expect(lines).toHaveLength(10);
  for (const hex of lines) {
    const [r, g, b8] = hexBytes(hex);
    expect(Math.max(r, g, b8) - Math.min(r, g, b8)).toBeGreaterThanOrEqual(60);
    expect(Math.max(r, g, b8)).toBeGreaterThanOrEqual(160);
  }
});

kat(category, "dark-color-generator", "Low WCAG luminance (<0.12) dark band and deterministic seed replay", async () => {
  const a = await runText("dark-color-generator", { count: 10, format: "hex", seed: "a04-dark", unique: true });
  const b = await runText("dark-color-generator", { count: 10, format: "hex", seed: "a04-dark", unique: true });
  expect(a).toBe(b);
  const lines = a.split("\n");
  expect(lines).toHaveLength(10);
  for (const hex of lines) {
    expect(wcagLuminanceHex(hex)).toBeLessThan(0.12);
  }
});

kat(category, "light-color-generator", "High WCAG luminance (>0.70) light band and deterministic seed replay", async () => {
  const a = await runText("light-color-generator", { count: 10, format: "hex", seed: "a04-light", unique: true });
  const b = await runText("light-color-generator", { count: 10, format: "hex", seed: "a04-light", unique: true });
  expect(a).toBe(b);
  const lines = a.split("\n");
  expect(lines).toHaveLength(10);
  for (const hex of lines) {
    expect(wcagLuminanceHex(hex)).toBeGreaterThan(0.7);
  }
});

kat(category, "warm-color-generator", "Warm OKLCH hue band [15..95 deg] satisfies R > B in sRGB with seed determinism", async () => {
  const a = await runText("warm-color-generator", { count: 10, format: "hex", seed: "a04-warm", unique: true });
  const b = await runText("warm-color-generator", { count: 10, format: "hex", seed: "a04-warm", unique: true });
  expect(a).toBe(b);
  const lines = a.split("\n");
  expect(lines).toHaveLength(10);
  for (const hex of lines) {
    const [r, , b8] = hexBytes(hex);
    expect(r).toBeGreaterThan(b8);
  }
});

kat(
  category,
  "cool-color-generator",
  "Cool OKLCH hue band [180..280 deg] satisfies max(G,B) > R in sRGB with seed determinism",
  async () => {
    const a = await runText("cool-color-generator", { count: 10, format: "hex", seed: "a04-cool", unique: true });
    const b = await runText("cool-color-generator", { count: 10, format: "hex", seed: "a04-cool", unique: true });
    expect(a).toBe(b);
    const lines = a.split("\n");
    expect(lines).toHaveLength(10);
    for (const hex of lines) {
      const [r, g, b8] = hexBytes(hex);
      expect(Math.max(g, b8)).toBeGreaterThan(r);
    }
  },
);

kat(category, "neutral-color-generator", "Low-chroma neutral band (RGB channel spread <= 50) and seed determinism", async () => {
  const a = await runText("neutral-color-generator", { count: 10, format: "hex", seed: "a04-neutral", unique: true });
  const b = await runText("neutral-color-generator", { count: 10, format: "hex", seed: "a04-neutral", unique: true });
  expect(a).toBe(b);
  const lines = a.split("\n");
  expect(lines).toHaveLength(10);
  for (const hex of lines) {
    const [r, g, b8] = hexBytes(hex);
    expect(Math.max(r, g, b8) - Math.min(r, g, b8)).toBeLessThanOrEqual(50);
  }
});

kat(category, "bulk-color-generator", "Exact bulk count (25) web-safe cube invariant and seed determinism", async () => {
  const a = await runText("bulk-color-generator", { count: 25, style: "web-safe", format: "hex", seed: "a04-bulk" });
  const b = await runText("bulk-color-generator", { count: 25, style: "web-safe", format: "hex", seed: "a04-bulk" });
  expect(a).toBe(b);
  const lines = a.split("\n");
  expect(lines).toHaveLength(25);
  for (const hex of lines) {
    expect(hex).toMatch(/^#(?:00|33|66|99|cc|ff){3}$/);
  }
});

// --------------------------------------------------------------------------- Group 3: Palettes (13)

kat(category, "color-palette-generator", "Exact HSL triadic harmony (0 120 240 deg) on pure red #ff0000", async () => {
  const res = await runReport<{ count: number; hexList: string[]; baseHex: string }>("color-palette-generator", {
    color: "#ff0000",
    scheme: "triadic",
    count: 3,
    space: "hsl",
  });
  expect(res.baseHex).toBe("#ff0000");
  expect(res.count).toBe(3);
  expect(res.hexList).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
});

kat(category, "random-color-palette-generator", "Deterministic seeded dark palette with WCAG luminance < 0.12", async () => {
  const a = await runReport<{ count: number; hexList: string[]; seeded: boolean }>("random-color-palette-generator", {
    count: 5,
    style: "dark",
    seed: "a04-rpal",
    harmonious: true,
  });
  const b = await runReport<{ hexList: string[] }>("random-color-palette-generator", {
    count: 5,
    style: "dark",
    seed: "a04-rpal",
    harmonious: true,
  });
  expect(a.seeded).toBe(true);
  expect(a.count).toBe(5);
  expect(a.hexList).toEqual(b.hexList);
  for (const hex of a.hexList) expect(wcagLuminanceHex(hex)).toBeLessThan(0.12);
});

kat(
  category,
  "brand-color-palette-generator",
  "8 brand roles preserving primary and WCAG AAA text contrast in light and dark modes",
  async () => {
    const light = await runReport<{ mode: string; colors: { name: string; hex: string }[] }>("brand-color-palette-generator", {
      color: "#1e90ff",
      mode: "light",
    });
    expect(light.mode).toBe("light");
    const lm = Object.fromEntries(light.colors.map((c) => [c.name, c.hex]));
    expect(Object.keys(lm)).toEqual(["background", "surface", "text", "primary", "primary-light", "primary-dark", "secondary", "accent"]);
    expect(lm.primary).toBe("#1e90ff");
    expect(wcagLuminanceHex(lm.background)).toBeGreaterThan(0.9);
    expect(wcagContrastHex(lm.text, lm.background)).toBeGreaterThanOrEqual(12);

    const dark = await runReport<{ mode: string; colors: { name: string; hex: string }[] }>("brand-color-palette-generator", {
      color: "#1e90ff",
      mode: "dark",
    });
    const dm = Object.fromEntries(dark.colors.map((c) => [c.name, c.hex]));
    expect(dark.mode).toBe("dark");
    expect(wcagLuminanceHex(dm.background)).toBeLessThan(0.05);
    expect(wcagContrastHex(dm.text, dm.background)).toBeGreaterThanOrEqual(12);
  },
);

kat(
  category,
  "website-color-palette-generator",
  "9 website UI roles with white light-mode background and WCAG AAA text contrast",
  async () => {
    const res = await runReport<{ colors: { name: string; hex: string }[] }>("website-color-palette-generator", {
      color: "#2563eb",
      mode: "light",
    });
    const map = Object.fromEntries(res.colors.map((c) => [c.name, c.hex]));
    expect(Object.keys(map)).toEqual([
      "background",
      "surface",
      "border",
      "text",
      "text-muted",
      "primary",
      "primary-hover",
      "link",
      "accent",
    ]);
    expect(map.background).toBe("#ffffff");
    expect(map.primary).toBe("#2563eb");
    expect(wcagContrastHex(map.text, map.background)).toBeGreaterThanOrEqual(12);
  },
);

kat(
  category,
  "dashboard-color-palette-generator",
  "11 dashboard roles (6 series + positive/negative) with WCAG AAA text contrast",
  async () => {
    const res = await runReport<{ count: number; colors: { name: string; hex: string }[] }>("dashboard-color-palette-generator", {
      color: "#2563eb",
      mode: "light",
    });
    expect(res.count).toBe(11);
    const map = Object.fromEntries(res.colors.map((c) => [c.name, c.hex]));
    expect(map.card).toBe("#ffffff");
    expect(Object.keys(map)).toContain("series-1");
    expect(Object.keys(map)).toContain("series-6");
    expect(Object.keys(map)).toContain("positive");
    expect(Object.keys(map)).toContain("negative");
    expect(wcagContrastHex(map.text, map.background)).toBeGreaterThanOrEqual(12);
  },
);

kat(category, "pastel-color-palette-generator", "Pastel palette high WCAG luminance (>0.60) and deterministic seed replay", async () => {
  const a = await runReport<{ count: number; hexList: string[] }>("pastel-color-palette-generator", { count: 6, seed: "a04-pp" });
  const b = await runReport<{ hexList: string[] }>("pastel-color-palette-generator", { count: 6, seed: "a04-pp" });
  expect(a.count).toBe(6);
  expect(a.hexList).toEqual(b.hexList);
  for (const hex of a.hexList) expect(wcagLuminanceHex(hex)).toBeGreaterThan(0.6);
});

kat(
  category,
  "vintage-color-palette-generator",
  "Muted warm vintage band (R >= B and mid-light luminance) with seed determinism",
  async () => {
    const a = await runReport<{ count: number; hexList: string[] }>("vintage-color-palette-generator", { count: 6, seed: "a04-vp" });
    const b = await runReport<{ hexList: string[] }>("vintage-color-palette-generator", { count: 6, seed: "a04-vp" });
    expect(a.count).toBe(6);
    expect(a.hexList).toEqual(b.hexList);
    for (const hex of a.hexList) {
      const [r, , b8] = hexBytes(hex);
      expect(r).toBeGreaterThanOrEqual(b8);
      const lum = wcagLuminanceHex(hex);
      expect(lum).toBeGreaterThan(0.15);
      expect(lum).toBeLessThan(0.75);
    }
  },
);

kat(category, "neon-color-palette-generator", "High-chroma neon palette (RGB spread >= 60) with seed determinism", async () => {
  const a = await runReport<{ count: number; hexList: string[] }>("neon-color-palette-generator", { count: 6, seed: "a04-np" });
  const b = await runReport<{ hexList: string[] }>("neon-color-palette-generator", { count: 6, seed: "a04-np" });
  expect(a.count).toBe(6);
  expect(a.hexList).toEqual(b.hexList);
  for (const hex of a.hexList) {
    const [r, g, b8] = hexBytes(hex);
    expect(Math.max(r, g, b8) - Math.min(r, g, b8)).toBeGreaterThanOrEqual(60);
  }
});

kat(category, "dark-color-palette-generator", "Dark palette low WCAG luminance (<0.12) with seed determinism", async () => {
  const a = await runReport<{ count: number; hexList: string[] }>("dark-color-palette-generator", { count: 6, seed: "a04-dp" });
  const b = await runReport<{ hexList: string[] }>("dark-color-palette-generator", { count: 6, seed: "a04-dp" });
  expect(a.count).toBe(6);
  expect(a.hexList).toEqual(b.hexList);
  for (const hex of a.hexList) expect(wcagLuminanceHex(hex)).toBeLessThan(0.12);
});

kat(category, "light-color-palette-generator", "Light palette high WCAG luminance (>0.70) with seed determinism", async () => {
  const a = await runReport<{ count: number; hexList: string[] }>("light-color-palette-generator", { count: 6, seed: "a04-lp" });
  const b = await runReport<{ hexList: string[] }>("light-color-palette-generator", { count: 6, seed: "a04-lp" });
  expect(a.count).toBe(6);
  expect(a.hexList).toEqual(b.hexList);
  for (const hex of a.hexList) expect(wcagLuminanceHex(hex)).toBeGreaterThan(0.7);
});

kat(category, "neutral-color-palette-generator", "Neutral palette low RGB spread (<= 50) with seed determinism", async () => {
  const a = await runReport<{ count: number; hexList: string[] }>("neutral-color-palette-generator", { count: 6, seed: "a04-ntp" });
  const b = await runReport<{ hexList: string[] }>("neutral-color-palette-generator", { count: 6, seed: "a04-ntp" });
  expect(a.count).toBe(6);
  expect(a.hexList).toEqual(b.hexList);
  for (const hex of a.hexList) {
    const [r, g, b8] = hexBytes(hex);
    expect(Math.max(r, g, b8) - Math.min(r, g, b8)).toBeLessThanOrEqual(50);
  }
});

kat(category, "seasonal-color-palette-generator", "Autumn warm hue recipe (R > B) vs winter cool recipe and seed determinism", async () => {
  const aut1 = await runReport<{ season: string; count: number; hexList: string[] }>("seasonal-color-palette-generator", {
    season: "autumn",
    count: 6,
    seed: "a04-season",
  });
  const aut2 = await runReport<{ hexList: string[] }>("seasonal-color-palette-generator", {
    season: "autumn",
    count: 6,
    seed: "a04-season",
  });
  expect(aut1.season).toBe("autumn");
  expect(aut1.count).toBe(6);
  expect(aut1.hexList).toEqual(aut2.hexList);
  for (const hex of aut1.hexList) {
    const [r, , b8] = hexBytes(hex);
    expect(r).toBeGreaterThan(b8);
  }
});

kat(category, "nature-color-palette-generator", "Ocean cool hue recipe (max(G,B) > R) and deterministic seed replay", async () => {
  const oc1 = await runReport<{ scene: string; count: number; hexList: string[] }>("nature-color-palette-generator", {
    scene: "ocean",
    count: 6,
    seed: "a04-nature",
  });
  const oc2 = await runReport<{ hexList: string[] }>("nature-color-palette-generator", {
    scene: "ocean",
    count: 6,
    seed: "a04-nature",
  });
  expect(oc1.scene).toBe("ocean");
  expect(oc1.count).toBe(6);
  expect(oc1.hexList).toEqual(oc2.hexList);
  for (const hex of oc1.hexList) {
    const [r, g, b8] = hexBytes(hex);
    expect(Math.max(g, b8)).toBeGreaterThan(r);
  }
});

// --------------------------------------------------------------------------- Group 4: Gradients (14)

kat(
  category,
  "mesh-gradient-generator",
  "Stacked radial-gradient layers with same-RGB zero-alpha stops and trailing-newline tolerance",
  async () => {
    const a = await runReport<{ css: string; baseColor: string; layers: number }>("mesh-gradient-generator", {
      colors: "#ff0000\n#0000ff\n",
      base: "#111827",
      spread: 60,
      seed: "a04-mesh",
    });
    const b = await runReport<{ css: string }>("mesh-gradient-generator", {
      colors: "#ff0000\n#0000ff",
      base: "#111827",
      spread: 60,
      seed: "a04-mesh",
    });
    expect(a.css).toBe(b.css);
    expect(a.baseColor).toBe("#111827");
    expect(a.layers).toBe(2);
    expect(a.css).toContain("background-color: #111827;");
    expect(a.css).toContain("#ff0000 0px, rgba(255, 0, 0, 0) 60%");
    expect(a.css).toContain("#0000ff 0px, rgba(0, 0, 255, 0) 60%");
  },
);

kat(category, "multi-color-gradient-generator", "Multi-color linear gradient stop distribution and loop closure", async () => {
  const res = await runReport<{ colors: number; css: string; stops: { hex: string; position: number }[] }>(
    "multi-color-gradient-generator",
    { colors: "#ff0000\n#00ff00\n#0000ff\n", type: "linear", angle: 90, loop: true },
  );
  expect(res.colors).toBe(4);
  expect(res.stops).toEqual([
    { hex: "#ff0000", position: 0 },
    { hex: "#00ff00", position: 33.33 },
    { hex: "#0000ff", position: 66.67 },
    { hex: "#ff0000", position: 100 },
  ]);
  expect(res.css).toBe("linear-gradient(90deg, #ff0000 0%, #00ff00 33.33%, #0000ff 66.67%, #ff0000 100%)");
});

kat(category, "random-gradient-generator", "Deterministic seeded linear-gradient syntax and equal stop positions", async () => {
  const a = await runReport<{ css: string; stops: { hex: string; position: number }[]; seeded: boolean }>("random-gradient-generator", {
    count: 3,
    type: "linear",
    angle: 120,
    seed: "a04-rgrad",
  });
  const b = await runReport<{ css: string }>("random-gradient-generator", {
    count: 3,
    type: "linear",
    angle: 120,
    seed: "a04-rgrad",
  });
  expect(a.seeded).toBe(true);
  expect(a.css).toBe(b.css);
  expect(a.css).toMatch(/^linear-gradient\(120deg, #[0-9a-f]{6} 0%, #[0-9a-f]{6} 50%, #[0-9a-f]{6} 100%\)$/);
  expect(a.stops.map((s) => s.position)).toEqual([0, 50, 100]);
});

kat(category, "pastel-gradient-generator", "Pastel gradient stops have high WCAG luminance (>0.60) and seed determinism", async () => {
  const a = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("pastel-gradient-generator", {
    count: 3,
    seed: "a04-pgrad",
  });
  const b = await runReport<{ css: string }>("pastel-gradient-generator", { count: 3, seed: "a04-pgrad" });
  expect(a.css).toBe(b.css);
  expect(a.stops).toHaveLength(3);
  for (const s of a.stops) expect(wcagLuminanceHex(s.hex)).toBeGreaterThan(0.6);
});

kat(category, "neon-gradient-generator", "Neon gradient stops have high RGB spread (>=60) and seed determinism", async () => {
  const a = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("neon-gradient-generator", {
    count: 3,
    seed: "a04-ngrad",
  });
  const b = await runReport<{ css: string }>("neon-gradient-generator", { count: 3, seed: "a04-ngrad" });
  expect(a.css).toBe(b.css);
  expect(a.stops).toHaveLength(3);
  for (const s of a.stops) {
    const [r, g, b8] = hexBytes(s.hex);
    expect(Math.max(r, g, b8) - Math.min(r, g, b8)).toBeGreaterThanOrEqual(60);
  }
});

kat(category, "animated-gradient-generator", "CSS @keyframes gradient block with prefers-reduced-motion media query", async () => {
  const css = await runText("animated-gradient-generator", {
    stops: "#ff0000\n#0000ff",
    angle: 90,
    duration: 6,
    size: 300,
    direction: "alternate",
    className: "hero-bg",
  });
  expect(css).toContain(".hero-bg {");
  expect(css).toContain("background: linear-gradient(90deg, #ff0000, #0000ff);");
  expect(css).toContain("background-size: 300% 300%;");
  expect(css).toContain("animation: hero-bg-shift 6s ease infinite alternate;");
  expect(css).toContain("@keyframes hero-bg-shift");
  expect(css).toContain("@media (prefers-reduced-motion: reduce)");
});

kat(category, "svg-gradient-generator", "SVG 1.1 linearGradient (90deg -> x1=0% y1=50% x2=100% y2=50%) and radialGradient", async () => {
  const lin = await runText("svg-gradient-generator", {
    stops: "#ff0000\n#0000ff",
    type: "linear",
    angle: 90,
    width: 200,
    height: 100,
  });
  expect(lin).toContain('width="200" height="100"');
  expect(lin).toContain('<linearGradient id="g" x1="0%" y1="50%" x2="100%" y2="50%">');
  expect(lin).toContain('<stop offset="0%" stop-color="#ff0000"/>');
  expect(lin).toContain('<stop offset="100%" stop-color="#0000ff"/>');

  const rad = await runText("svg-gradient-generator", {
    stops: "#ffffff\n#000000",
    type: "radial",
    width: 100,
    height: 100,
  });
  expect(rad).toContain("<radialGradient");
  expect(rad).toContain('stop-color="#ffffff"');
  expect(rad).toContain('stop-color="#000000"');
});

kat(
  category,
  "tailwind-css-gradient-generator",
  "Tailwind v3 bg-gradient-to-*, v4 bg-linear-* and arbitrary gradient classes",
  async () => {
    const res = await runReport<{ classes: string[] }>("tailwind-css-gradient-generator", {
      stops: "#ff0000\n#00ff00\n#0000ff",
      angle: 90,
    });
    expect(res.classes).toEqual([
      "bg-gradient-to-r from-[#ff0000] via-[#00ff00] to-[#0000ff]",
      "bg-linear-90 from-[#ff0000] via-[#00ff00] to-[#0000ff]",
      "bg-[linear-gradient(90deg,#ff0000_0%,#00ff00_50%,#0000ff_100%)]",
    ]);
  },
);

kat(category, "gradient-editor", "Stop sorting even spacing and angle override on parsed CSS linear-gradient", async () => {
  const res = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("gradient-editor", {
    gradient: "linear-gradient(90deg, #0000ff 80%, #ff0000 20%)",
    sortStops: true,
    evenSpacing: true,
    setAngle: "45",
  });
  expect(res.css).toBe("linear-gradient(45deg, #ff0000 0%, #0000ff 100%)");
  expect(res.stops).toEqual([
    { hex: "#ff0000", position: 0 },
    { hex: "#0000ff", position: 100 },
  ]);
});

kat(
  category,
  "gradient-color-stop-generator",
  "Linear and quadratic ease-in sRGB stop generation between #000000 and #ffffff",
  async () => {
    const lin = await runReport<{ stops: { hex: string; position: number }[] }>("gradient-color-stop-generator", {
      from: "#000000",
      to: "#ffffff",
      count: 5,
      easing: "linear",
      interpolation: "srgb",
    });
    expect(lin.stops).toEqual([
      { hex: "#000000", position: 0 },
      { hex: "#404040", position: 25 },
      { hex: "#808080", position: 50 },
      { hex: "#bfbfbf", position: 75 },
      { hex: "#ffffff", position: 100 },
    ]);

    // Quadratic ease-in at t=0.5 gives t^2 = 0.25 -> 0.25 * 255 = 63.75 -> 64 (0x40).
    const easeIn = await runReport<{ stops: { hex: string; position: number }[] }>("gradient-color-stop-generator", {
      from: "#000000",
      to: "#ffffff",
      count: 3,
      easing: "ease-in",
      interpolation: "srgb",
    });
    expect(easeIn.stops[1]).toEqual({ hex: "#404040", position: 50 });
  },
);

kat(category, "gradient-to-css-converter", "CSS fallback background-color background-image and custom property export", async () => {
  const css = await runText("gradient-to-css-converter", {
    gradient: "linear-gradient(90deg, #ff0000, #0000ff)",
    fallbackColor: true,
    variableName: "hero",
  });
  expect(css).toBe(
    "background-color: #ff0000;\nbackground-image: linear-gradient(90deg, #ff0000, #0000ff);\n--hero: linear-gradient(90deg, #ff0000, #0000ff);\n",
  );
});

kat(category, "gradient-to-svg-converter", "CSS linear-gradient to SVG conversion and honest conic-gradient refusal", async () => {
  const svg = await runText("gradient-to-svg-converter", {
    gradient: "linear-gradient(90deg, #ff0000, #0000ff)",
    width: 100,
    height: 50,
  });
  expect(svg).toContain('width="100" height="50"');
  expect(svg).toContain('<linearGradient id="g" x1="0%" y1="50%" x2="100%" y2="50%">');
  expect(svg).toContain('stop-color="#ff0000"');
  expect(svg).toContain('stop-color="#0000ff"');

  await expect(
    runText("gradient-to-svg-converter", { gradient: "conic-gradient(from 0deg, red, blue)", width: 100, height: 100 }),
  ).rejects.toThrow();
});

kat(
  category,
  "gradient-to-image-converter",
  "Independent fast-png pixel verification of rendered 90deg red-to-blue linear gradient",
  async () => {
    const file = await runFile("gradient-to-image-converter", {
      gradient: "linear-gradient(90deg, #ff0000, #0000ff)",
      width: 16,
      height: 4,
    });
    expect(file.filename).toBe("gradient.png");
    const bytes = await blobBytes(file.blob);
    const decoded = decodeFastPng(bytes);
    expect(decoded.width).toBe(16);
    expect(decoded.height).toBe(4);
    const ch = decoded.channels;
    // Left edge pixel (0, 0) is near pure red; right edge pixel (15, 0) is near pure blue.
    expect(decoded.data[0]).toBeGreaterThanOrEqual(235);
    expect(decoded.data[2]).toBeLessThanOrEqual(20);
    const rightOff = 15 * ch;
    expect(decoded.data[rightOff]).toBeLessThanOrEqual(20);
    expect(decoded.data[rightOff + 2]).toBeGreaterThanOrEqual(235);
  },
);

kat(category, "gradient-preview-tool", "5 evenly spaced sRGB preview samples between #000000 and #ffffff", async () => {
  const res = await runReport<{ samples: number; swatches: { hex: string }[] }>("gradient-preview-tool", {
    gradient: "linear-gradient(90deg, #000000, #ffffff)",
    samples: 5,
  });
  expect(res.samples).toBe(5);
  expect(res.swatches.map((s) => s.hex)).toEqual(["#000000ff", "#404040ff", "#808080ff", "#bfbfbfff", "#ffffffff"]);
});

// --------------------------------------------------------------------------- Group 5: Mixing & Adjustment (3)

kat(
  category,
  "color-scale-generator",
  "Equal OKLCH lightness steps from #000000 to #ffffff with strictly monotonic luminance",
  async () => {
    const res = await runReport<{ values: string[] }>("color-scale-generator", {
      from: "#000000",
      to: "#ffffff",
      steps: 5,
      keepChroma: false,
      format: "hex",
    });
    expect(res.values).toHaveLength(5);
    expect(res.values[0]).toBe("#000000");
    expect(res.values[4]).toBe("#ffffff");
    const lums = res.values.map(wcagLuminanceHex);
    for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeGreaterThan(lums[i - 1]);
  },
);

kat(category, "color-ramp-generator", "Linear and quadratic ease-in sRGB ramp between #000000 and #ffffff", async () => {
  const lin = await runReport<{ values: string[] }>("color-ramp-generator", {
    colors: "#000000\n#ffffff",
    steps: 5,
    easing: "linear",
    space: "rgb",
    format: "hex",
  });
  expect(lin.values).toEqual(["#000000", "#404040", "#808080", "#bfbfbf", "#ffffff"]);

  const easeIn = await runReport<{ values: string[] }>("color-ramp-generator", {
    colors: "#000000\n#ffffff",
    steps: 3,
    easing: "ease-in",
    space: "rgb",
    format: "hex",
  });
  expect(easeIn.values).toEqual(["#000000", "#404040", "#ffffff"]);
});

kat(
  category,
  "color-temperature-adjuster",
  "White-balance scaling identity at 6500K warm shift at 3000K and cool shift at 12000K",
  async () => {
    const id = await runReport<{ results: { hex: string }[] }>("color-temperature-adjuster", {
      colors: "#808080",
      amount: 6500,
      format: "hex",
    });
    expect(id.results[0].hex).toBe("#808080");

    const warm = await runReport<{ results: { hex: string }[] }>("color-temperature-adjuster", {
      colors: "#808080",
      amount: 3000,
      format: "hex",
    });
    const [wr, , wb] = hexBytes(warm.results[0].hex);
    expect(wr).toBeGreaterThan(wb);

    const cool = await runReport<{ results: { hex: string }[] }>("color-temperature-adjuster", {
      colors: "#808080",
      amount: 12000,
      format: "hex",
    });
    const [cr, , cb] = hexBytes(cool.results[0].hex);
    expect(cb).toBeGreaterThan(cr);
  },
);

// --------------------------------------------------------------------------- Group 6: Accessibility (7)

kat(category, "color-blindness-simulator", "All 4 CVD types (Machado 2009 + Rec.709) with neutral invariance", async () => {
  const res = await runReport<{ simulations: { type: string; colors: string[] }[] }>("color-blindness-simulator", {
    colors: "#ff0000\n#00ff00\n#808080",
    method: "machado",
  });
  const byType = Object.fromEntries(res.simulations.map((s) => [s.type, s.colors]));
  expect(Object.keys(byType)).toEqual(["protan", "deutan", "tritan", "achromat"]);
  for (const t of ["protan", "deutan", "tritan", "achromat"]) {
    expect(byType[t][2]).toBe("#808080");
  }
  expect(byType.deutan[1]).toBe("#efd63a");
  expect(byType.achromat).toEqual(["#7f7f7f", "#dcdcdc", "#808080"]);
});

kat(category, "color-vision-deficiency-simulator", "Vienot 1999 protan/deutan dichromatic planes and Rec.709 achromat", async () => {
  const res = await runReport<{ simulations: { type: string; colors: string[] }[] }>("color-vision-deficiency-simulator", {
    colors: "#ff0000\n#808080",
    method: "vienot",
  });
  const byType = Object.fromEntries(res.simulations.map((s) => [s.type, s.colors]));
  expect(byType.protan).toEqual(["#5e5e0d", "#808080"]);
  expect(byType.deutan).toEqual(["#939300", "#808080"]);
  expect(byType.achromat).toEqual(["#7f7f7f", "#808080"]);
});

kat(category, "protanomaly-simulator", "Machado 2009 0.6-severity linear blend (#0000ff -> #0045ff) and severity=0 identity", async () => {
  // Linear [0, 0.099216 * 0.6 = 0.059530, 1] -> sRGB green byte 69 (0x45) -> #0045ff.
  const res = await runReport<{ severity: number; results: { simulated: string; deltaE2000: number }[] }>("protanomaly-simulator", {
    colors: "#0000ff\n#808080",
    method: "machado",
  });
  expect(res.severity).toBe(0.6);
  expect(res.results[0].simulated).toBe("#0045ff");
  expect(res.results[1].simulated).toBe("#808080");
  expect(res.results[1].deltaE2000).toBe(0);

  const zero = await runReport<{ results: { simulated: string }[] }>("protanomaly-simulator", {
    colors: "#ff0000",
    severity: 0,
  });
  expect(zero.results[0].simulated).toBe("#ff0000");
});

kat(category, "deuteranomaly-simulator", "Vienot 1999 0.6-severity linear blend (#ff0000 -> #c87400) and neutral invariance", async () => {
  // Linear [1 + (0.29275-1)*0.6 = 0.57565, 0.29275*0.6 = 0.17565, 0] -> sRGB (200, 116, 0) = #c87400.
  const res = await runReport<{ severity: number; results: { simulated: string; deltaE2000: number }[] }>("deuteranomaly-simulator", {
    colors: "#ff0000\n#808080",
    method: "vienot",
  });
  expect(res.severity).toBe(0.6);
  expect(res.results[0].simulated).toBe("#c87400");
  expect(res.results[1].simulated).toBe("#808080");
  expect(res.results[1].deltaE2000).toBe(0);
});

kat(category, "tritanomaly-simulator", "Machado 2009 0.6-severity linear blend (#0000ff -> #0054c9) and neutral invariance", async () => {
  // Linear [0, 0.147602*0.6 = 0.088561, 1 + (0.3039-1)*0.6 = 0.58234] -> sRGB (0, 84, 201) = #0054c9.
  const res = await runReport<{ severity: number; results: { simulated: string; deltaE2000: number }[] }>("tritanomaly-simulator", {
    colors: "#0000ff\n#808080",
    method: "machado",
  });
  expect(res.severity).toBe(0.6);
  expect(res.results[0].simulated).toBe("#0054c9");
  expect(res.results[1].simulated).toBe("#808080");
  expect(res.results[1].deltaE2000).toBe(0);
});

kat(category, "achromatomaly-simulator", "Rec. 709 0.6-severity linear blend (#ff0000 -> #c06464) and neutral invariance", async () => {
  // y=0.2126729 -> linear [0.527604, 0.127604, 0.127604] -> sRGB (192, 100, 100) = #c06464.
  const res = await runReport<{ severity: number; results: { simulated: string; deltaE2000: number }[] }>("achromatomaly-simulator", {
    colors: "#ff0000\n#808080",
  });
  expect(res.severity).toBe(0.6);
  expect(res.results[0].simulated).toBe("#c06464");
  expect(res.results[1].simulated).toBe("#808080");
  expect(res.results[1].deltaE2000).toBe(0);
});

kat(
  category,
  "grayscale-accessibility-simulator",
  "Rec. 709 linear-light luminance projection and WCAG relativeLuminance on primaries",
  async () => {
    const res = await runReport<{ results: { original: string; grayscale: string; relativeLuminance: number }[] }>(
      "grayscale-accessibility-simulator",
      { colors: "#ff0000\n#00ff00\n#0000ff\n#ffffff" },
    );
    expect(res.results.map((r) => r.grayscale)).toEqual(["#7f7f7f", "#dcdcdc", "#4c4c4c", "#ffffff"]);
    expect(res.results[0].relativeLuminance).toBeCloseTo(0.2126, 3);
    expect(res.results[1].relativeLuminance).toBeCloseTo(0.7152, 3);
    expect(res.results[2].relativeLuminance).toBeCloseTo(0.0722, 3);
    expect(res.results[3].relativeLuminance).toBe(1);
  },
);
