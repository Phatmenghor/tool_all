import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildToolGuide } from "@/lib/tool-guide";
import { devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { toolVisual } from "@/lib/tool-visual";
import { CLIENT_ENGINE_CODES } from "@/tools/registry";
import type { ToolDefinitionJson } from "@/types/catalog";

/** The 62 flagship PDF tools (61 server-side + the client-side pdf-reader). */
const PDF_62 = `
pdf-to-word pdf-to-excel pdf-to-powerpoint pdf-to-jpg pdf-to-png pdf-to-webp pdf-to-txt pdf-to-csv pdf-to-html pdf-to-markdown pdf-to-json pdf-to-pdfa
word-to-pdf excel-to-pdf powerpoint-to-pdf jpg-to-pdf png-to-pdf webp-to-pdf tiff-to-pdf svg-to-pdf html-to-pdf markdown-to-pdf text-to-pdf
merge-pdf split-pdf split-pdf-by-page-count split-pdf-by-file-size extract-pdf-pages delete-pdf-pages rearrange-pdf-pages rotate-pdf reverse-pdf-pages crop-pdf resize-pdf-pages
add-page-numbers add-headers-and-footers watermark-pdf remove-watermark add-text-to-pdf add-images-to-pdf n-up-pdf pdf-booklet-maker
compress-pdf flatten-pdf repair-pdf convert-pdf-to-grayscale protect-pdf unlock-pdf redact-pdf remove-pdf-metadata
ocr-pdf sign-pdf verify-pdf-signature fill-pdf-forms flatten-pdf-forms extract-pdf-text extract-pdf-images extract-pdf-tables pdf-comparison pdf-metadata-viewer pdf-metadata-editor pdf-reader
`.split(/\s+/).filter(Boolean);

const KHMER = /[ក-៿]/;
const def = (slug: string): ToolDefinitionJson => ({
  files: slug === "text-to-pdf" || slug === "html-to-pdf" ? (null as never) : { label: "PDF file", accept: [".pdf"], min: slug === "merge-pdf" ? 2 : 1, max: slug === "merge-pdf" ? 20 : 1 },
  options: [{ name: "pages", label: "Pages", type: "pageRange" }],
  output: "pdf",
});

describe("curated PDF Tools (62)", () => {
  it("is exactly 62 unique slugs that never overlap Image or Developer tools", () => {
    expect(PDF_62).toHaveLength(62);
    expect(new Set(PDF_62).size).toBe(62);
    for (const s of PDF_62) {
      expect(imageGroupOf(s), s).toBeNull();
      expect(devGroupOf(s), s).toBeNull();
    }
  });

  it("keeps pdf-reader as the only client-side tool", () => {
    expect(CLIENT_ENGINE_CODES).toEqual(["pdf-reader"]);
    expect(PDF_62).toContain("pdf-reader");
  });

  it("gives every PDF tool an icon and colours", () => {
    for (const s of PDF_62) {
      const v = toolVisual(s);
      expect(v.Icon, s).toBeTruthy();
      expect(v.gradient, s).toContain("linear-gradient");
    }
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
    expect(toolVisual("ocr-pdf").Icon).not.toBe(toolVisual("merge-pdf").Icon);
  });

  for (const locale of ["en", "kh"] as const) {
    it(`builds a complete guide for all 62 tools (${locale})`, () => {
      for (const s of PDF_62) {
        const g = buildToolGuide({ tool: { name: `Tool ${s}`, slug: s, strategy: s === "pdf-reader" ? "CLIENT_SIDE" : "SERVER_PYTHON" }, definition: def(s), locale });
        expect(g.steps.length, s).toBeGreaterThanOrEqual(s === "pdf-reader" ? 2 : 3);
        expect(g.faqs.length, s).toBeGreaterThanOrEqual(s === "pdf-reader" ? 2 : 3);
        for (const t of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(t, s).not.toMatch(/guide\.[a-z]/i);
          expect(t, s).not.toContain("{{");
        }
      }
    });
  }

  it("keeps the bespoke pdf-to-word guide", () => {
    const g = buildToolGuide({ tool: { name: "PDF to Word", slug: "pdf-to-word", strategy: "SERVER_PYTHON" }, definition: def("pdf-to-word"), locale: "en" });
    expect(g.about.length).toBeGreaterThan(40);
    const kh = buildToolGuide({ tool: { name: "PDF to Word", slug: "pdf-to-word", strategy: "SERVER_PYTHON" }, definition: def("pdf-to-word"), locale: "kh" });
    expect(kh.about).toMatch(KHMER);
  });

  const root = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog");
  const run = existsSync(resolve(root, "pdf-master-243.json")) ? it : it.skip;
  run("matches the backend catalog files exactly", () => {
    const read = (f: string) => JSON.parse(readFileSync(resolve(root, f), "utf8")) as { slug: string }[];
    const slugs = new Set([...read("pdf-master-243.json"), ...read("pdf-platform-extra.json")].map((e) => e.slug));
    expect([...slugs].sort()).toEqual([...PDF_62].sort());
    expect(JSON.parse(readFileSync(resolve(root, "client-manifest.json"), "utf8"))).toEqual(["pdf-reader"]);
  });
});
