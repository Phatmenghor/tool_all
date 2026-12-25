/* Full coverage test across all 389 Color Tools (386 manifest + 3 legacy moved):
 * verifies every slug runs both its basic and advanced examples cleanly without throwing. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { COLOR_TOOLS } from "../index";
import { FileOut, TextOut } from "../../shared/report";
import toolsIndex from "../tools-index.json";

const manifest = JSON.parse(readFileSync(resolve(__dirname, "../../../../../../../docs/color-tools-manifest.json"), "utf8")) as {
  tools: { slug: string; name: string; groupSlug: string }[];
};

const LEGACY_MOVED = ["tints-and-shades-generator", "color-contrast-matrix-checker", "color-picker-inspector"] as const;

describe("Color Tools registry and examples", () => {
  it("keeps tools-index.json identical to the docs manifest (slug, name, group)", () => {
    expect(toolsIndex).toEqual(manifest.tools.map(({ slug, name, groupSlug }) => ({ slug, name, groupSlug })));
  });

  it("registers every manifest slug and all 3 legacy moved slugs (389 total)", () => {
    const missing = manifest.tools.filter((t) => !(t.slug in COLOR_TOOLS)).map((t) => t.slug);
    expect(missing).toEqual([]);
    for (const slug of LEGACY_MOVED) {
      expect(COLOR_TOOLS[slug]).toBeDefined();
    }
    expect(Object.keys(COLOR_TOOLS).length).toBe(manifest.tools.length + LEGACY_MOVED.length);
  });

  it("executes both basic and advanced examples for all 389 tools", async () => {
    const slugs = Object.keys(COLOR_TOOLS);
    let ran = 0;
    for (const slug of slugs) {
      const tool = COLOR_TOOLS[slug];
      expect(tool.examples.length).toBe(2);
      for (const ex of tool.examples) {
        const res = await tool.run({ text: "", files: [], options: ex });
        expect(res).toBeTruthy();
        if (res instanceof TextOut) {
          expect(res.text.length).toBeGreaterThan(0);
        } else if (res instanceof FileOut) {
          expect(res.blob.size).toBeGreaterThan(0);
        } else {
          expect(Object.keys(res as Record<string, unknown>).length).toBeGreaterThan(0);
        }
        ran++;
      }
    }
    expect(ran).toBe(slugs.length * 2);
  });

  it("labels approximate and experimental tools honestly", () => {
    expect(COLOR_TOOLS["apca-contrast-calculator"].status).toBe("experimental");
    expect(COLOR_TOOLS["css-color-mix-generator"].status).toBe("experimental");
    expect(COLOR_TOOLS["css-relative-color-generator"].status).toBe("experimental");
    expect(COLOR_TOOLS["css-filter-to-hex-approximation-tool"].status).toBe("approximate");
    expect(COLOR_TOOLS["ral-color-reference"].status).toBe("approximate");
    expect(COLOR_TOOLS["color-blindness-simulator"].status).toBe("approximate");
    expect(COLOR_TOOLS["protanopia-simulator"].status).toBe("approximate");
    expect(COLOR_TOOLS["color-temperature-chart"].status).toBe("approximate");
  });
});
