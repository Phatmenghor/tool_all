/* The calculator / unit / date-time / colour / QR family: every slug has a screen, every engine runs on a real example, and every label used by the screens exists in English and Khmer. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import calcGolden from "@/tools/client/calculator/__tests__/calculator-golden.json";
import unitsGolden from "@/tools/client/units/__tests__/golden.json";
import dateGolden from "@/tools/client/datetime/__tests__/golden.json";
import colorGolden from "@/tools/client/color/__tests__/golden.json";
import { getToolScreen } from "@/workspace/registry";
import { SAMPLES } from "@/workspace/screens/calc-units-color-qr/family-input";
import en from "@/i18n/messages/en.json";
import kh from "@/i18n/messages/kh.json";
import "@/workspace/screens";

const CATEGORIES = ["calculator-tools", "unit-conversion-tools", "date-time-tools", "color-tools", "qr-barcode-tools"] as const;
type Case = { slug: string; options: Record<string, unknown>; ok?: unknown };
const goldenCases: Case[] = [
  ...(calcGolden as Case[]),
  ...(unitsGolden.cases as Case[]),
  ...(dateGolden.cases as Case[]),
  ...(colorGolden.cases as Case[]),
];

describe("calc/units/date-time/colour/qr family", () => {
  it("covers exactly 34 tools, each with a screen", () => {
    const slugs = CATEGORIES.flatMap((c) => CLIENT_CATEGORY_SLUGS[c]);
    expect(slugs).toHaveLength(34);
    for (const c of CATEGORIES)
      for (const slug of CLIENT_CATEGORY_SLUGS[c]) {
        const screen = getToolScreen(slug, c);
        expect(screen, slug).toBeDefined();
        expect(screen?.layout, slug).toBeDefined();
        expect(screen?.legacy, slug).not.toBe(true);
      }
  });

  it("every non-file engine runs on an example and gives a result", async () => {
    const engines: Record<string, (i: { text: string; options: Record<string, unknown>; files: File[] }) => unknown> = {};
    for (const c of CATEGORIES) Object.assign(engines, await loadCategoryEngines(c));
    const optionsFor = (slug: string): Record<string, unknown> | null => {
      const g = goldenCases.find((x) => x.slug === slug && x.ok);
      if (g) return g.options;
      if (SAMPLES[slug]) return SAMPLES[slug];
      if (slug === "styled-qr-code-generator")
        return {
          text: "https://example.com",
          shape: "rounded",
          eyes: "rounded",
          dark: "#111827",
          dark2: "#111827",
          light: "#ffffff",
          scale: 8,
          border: 4,
          logoSize: 20,
          errorCorrection: "M",
        };
      return null; // scanners need a picture; covered in the browser check
    };
    let ran = 0;
    for (const c of CATEGORIES)
      for (const slug of CLIENT_CATEGORY_SLUGS[c]) {
        const options = optionsFor(slug);
        if (!options) continue;
        const result = await engines[slug]({ text: "", options, files: [] });
        expect(result, slug).toBeTruthy();
        ran++;
      }
    expect(ran).toBe(32);
  });

  it("every label key used by the screens exists in English and Khmer", () => {
    const dir = join(__dirname, "..", "screens", "calc-units-color-qr");
    const used = new Set<string>();
    for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n) && n !== "messages.ts")) {
      const src = readFileSync(join(dir, f), "utf8");
      for (const mt of src.matchAll(/\bm\("([a-z]\.[A-Za-z]+)"/g)) used.add(mt[1]);
    }
    const has = (tree: unknown, key: string) =>
      key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), tree) !==
      undefined;
    for (const key of used) {
      expect(has(en.screens.calc, key), `en ${key}`).toBe(true);
      expect(has(kh.screens.calc, key), `kh ${key}`).toBe(true);
    }
  });
});
