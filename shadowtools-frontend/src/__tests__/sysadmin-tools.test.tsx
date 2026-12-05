import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { CategoryIcon } from "@/components/site/category-icon";
import type { ToolDefinitionJson } from "@/types/catalog";
import { buildToolGuide } from "@/lib/tool-guide";
import { devGroupOf } from "@/lib/dev-tools";
import { fileGroupOf } from "@/lib/file-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { officeGroupOf } from "@/lib/office-tools";
import { dataGroupOf } from "@/lib/data-tools";
import { qrGroupOf } from "@/lib/qr-tools";
import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { colorGroupOf } from "@/lib/color-tools";
import { fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import { SYSADMIN_GROUPS, SYSADMIN_TOOL_SLUGS, sysadminExtraKey, sysadminGroupOf } from "@/lib/sysadmin-tools";
import { toolVisual } from "@/lib/tool-visual";

const SLUGS = Object.values(SYSADMIN_GROUPS).flat();
const KHMER = /[ក-៿]/;
const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({ files: null, options: [{ name: "n", label: "Number", type: "number", default: 5, min: 1, max: 100 }], output: "json", ...over });

describe("System Administration Tools classification", () => {
  it("has exactly 20 unique slugs in the right groups", () => {
    expect(SLUGS).toHaveLength(20);
    expect(new Set(SLUGS).size).toBe(20);
    expect(SYSADMIN_TOOL_SLUGS.size).toBe(20);
    expect(Object.fromEntries(Object.entries(SYSADMIN_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({"config": 10, "analyze": 6, "calc": 4});
  });

  it("never overlaps another suite", () => {
    for (const slug of SLUGS) {
      for (const f of [imageGroupOf, devGroupOf, textGroupOf, fileGroupOf, officeGroupOf, dataGroupOf, qrGroupOf, calcGroupOf, timeGroupOf, unitGroupOf, randomGroupOf, colorGroupOf, fontGroupOf]) expect(f(slug), slug).toBeNull();
      expect(extraToolOf(slug)?.ns, slug).toBe("sysadmin");
      expect(sysadminGroupOf(slug), slug).toBeTruthy();
    }
    expect(sysadminGroupOf("merge-pdf")).toBeNull();
    expect(sysadminExtraKey("dockerfile-linter-best-practices")).toBe("dockerfileLinterBestPractices");
  });
});

describe("System Administration Tools icons", () => {
  it("gives every tool an icon and a gradient", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(10);
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
  });

  it("shows the category icon", () => {
    const { container } = render(<CategoryIcon name="Terminal" />);
    expect(container.querySelector("svg")?.getAttribute("class")).not.toContain("lucide-wrench");
  });
});

describe("System Administration Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide for every tool (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBeGreaterThanOrEqual(4);
        expect(g.faqs.length, slug).toBeGreaterThanOrEqual(4);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") for (const s of [g.steps[1], g.about, g.limits[0], g.faqs[0].q, g.faqs[0].a, g.privacy]) expect(s, slug).toMatch(KHMER);
      }
    });
  }
});

describe("backend System Administration Tools catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/system-admin-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 20 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((x) => x.slug).sort()).toEqual([...SLUGS].sort());
    for (const x of catalog) {
      expect(x.categoryCode).toBe("cat_sysadmin");
      expect(x.status).toBe("READY");
      expect(x.strategy).toBe("SERVER_PYTHON");
      expect(x.khName).toMatch(KHMER);
      expect(x.khShortDesc).toMatch(KHMER);
      expect(x.limitations.length).toBeGreaterThan(20);
      if (x.definition.files) {
        expect(x.definition.files.min, x.slug).toBeGreaterThanOrEqual(0);
        expect(x.definition.files.accept.length, x.slug).toBeGreaterThan(0);
      }
      for (const f of x.definition.options) {
        expect(f.label.length, `${x.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "select") expect((f.options ?? []).length, `${x.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "number") expect(f.min !== undefined && f.max !== undefined, `${x.slug}.${f.name}`).toBe(true);
        if (f.type === "text" || f.type === "textarea") expect(f.placeholder || f.default !== undefined || f.example !== undefined, `${x.slug}.${f.name}`).toBeTruthy();
      }
      for (const locale of ["en", "kh"] as const) {
        const g = buildToolGuide({ tool: { name: x.name, slug: x.slug, strategy: "SERVER_PYTHON" }, definition: x.definition, locale });
        expect(g.steps.length, x.slug).toBe(4);
        for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(s, x.slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, x.slug).not.toContain("{{");
        }
      }
    }
  });

  const syncPath = resolve(__dirname, "../../../shadowtools-backend/src/main/java/com/shadowtools/features/catalog/service/CatalogSyncService.java");
  (existsSync(syncPath) ? it : it.skip)("seeds the category with its icon and a description under the 400-character database limit", () => {
    const sync = readFileSync(syncPath, "utf8");
    const m = sync.match(/new CategorySeed\("cat_sysadmin", "system-admin-tools", [^\n]*"Terminal",\n\s*"([^"]+)"/);
    expect(m).toBeTruthy();
    expect(m![1].length).toBeLessThan(400);
    expect(sync).toMatch(/new CategorySeed\("cat_sysadmin"[\s\S]*?, 33, 20\)/);
  });
});
