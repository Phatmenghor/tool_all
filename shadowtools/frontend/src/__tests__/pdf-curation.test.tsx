import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { toolVisual } from "@/lib/tool-visual";
import { CLIENT_CATEGORY_OF } from "@/tools/client";
import { CLIENT_ENGINE_CODES } from "@/tools/registry";

/** The 22 curated flagship PDF tools (all browser-side). */
const PDF_22 = `
pdf-to-word pdf-to-excel pdf-to-powerpoint pdf-to-jpg pdf-to-png
word-to-pdf excel-to-pdf powerpoint-to-pdf jpg-to-pdf png-to-pdf
merge-pdf split-pdf delete-pdf-pages extract-pdf-pages rearrange-pdf-pages rotate-pdf
add-page-numbers watermark-pdf protect-pdf unlock-pdf compress-pdf sign-pdf
`
  .split(/\s+/)
  .filter(Boolean);

describe("curated PDF Tools (22)", () => {
  it("is exactly 22 unique slugs that never overlap Image or Developer tools", () => {
    expect(PDF_22).toHaveLength(22);
    expect(new Set(PDF_22).size).toBe(22);
    for (const s of PDF_22) {
      expect(imageGroupOf(s), s).toBeNull();
      expect(devGroupOf(s), s).toBeNull();
    }
  });

  it("registers the 22 frontend PDF tools inside PDF_22", () => {
    const pdfCodes = CLIENT_ENGINE_CODES.filter((c) => !(c in CLIENT_CATEGORY_OF));
    expect(pdfCodes).toHaveLength(22);
    for (const code of pdfCodes) {
      expect(PDF_22).toContain(code);
    }
  });

  it("gives every PDF tool an icon and colours", () => {
    for (const s of PDF_22) {
      const v = toolVisual(s);
      expect(v.Icon, s).toBeTruthy();
      expect(v.gradient, s).toContain("linear-gradient");
    }
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
    expect(toolVisual("sign-pdf").Icon).not.toBe(toolVisual("merge-pdf").Icon);
  });

  const root = resolve(__dirname, "../../../backend/seed-history/category");
  const run = existsSync(resolve(root, "pdf-master-243.json")) ? it : it.skip;
  run("matches the backend category files exactly", () => {
    const read = (f: string) => JSON.parse(readFileSync(resolve(root, f), "utf8")) as { slug: string }[];
    const slugs = new Set([...read("pdf-master-243.json"), ...read("pdf-platform-extra.json")].map((e) => e.slug));
    expect([...slugs].sort()).toEqual([...PDF_22].sort());
    expect(JSON.parse(readFileSync(resolve(root, "../../src/main/resources/category/client-manifest.json"), "utf8"))).toEqual(
      [...CLIENT_ENGINE_CODES].sort(),
    );
  });
});
