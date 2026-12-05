import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { ResultPanel } from "@/components/tools/result-panel";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import type { JobResponse, PlanLimits, ToolDetail } from "@/types/catalog";
import { buildToolGuide } from "@/lib/tool-guide";
import { IMAGE_GROUPS, IMAGE_TOOL_SLUGS, imageExtraKey, imageGroupOf } from "@/lib/image-tools";
import { toolVisual } from "@/lib/tool-visual";
import type { ToolDefinitionJson } from "@/types/catalog";

const SLUGS = Object.values(IMAGE_GROUPS).flat();
const KHMER = /[ក-៿]/;
const generic = (slug: string): ToolDefinitionJson => ({
  files: { label: "Images", accept: [".jpg", ".png"], min: 1, max: 20 },
  options: [{ name: "quality", label: "Quality (1-100)", type: "number" }, { name: "format", label: "Save as", type: "select" }],
  output: slug === "image-metadata-viewer" ? "json" : "png|zip",
});

describe("Image Tools classification", () => {
  it("has exactly 60 unique slugs across six groups", () => {
    expect(SLUGS).toHaveLength(60);
    expect(new Set(SLUGS).size).toBe(60);
    expect(IMAGE_TOOL_SLUGS.size).toBe(60);
    expect(Object.fromEntries(Object.entries(IMAGE_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ convert: 20, compress: 5, geometry: 11, filters: 12, privacy: 5, compose: 7 });
  });

  it("does not touch PDF slugs", () => {
    expect(imageGroupOf("merge-pdf")).toBeNull();
    expect(imageGroupOf("jpg-to-pdf")).toBeNull();
    expect(imageGroupOf("compress-pdf")).toBeNull();
    expect(imageGroupOf("jpg-to-png")).toBe("convert");
  });

  it("builds camelCase keys for per-tool extras", () => {
    expect(imageExtraKey("svg-to-png")).toBe("svgToPng");
    expect(imageExtraKey("optimize-image-for-web")).toBe("optimizeImageForWeb");
  });
});

describe("Image Tools icons", () => {
  it("gives every image tool its own icon family, never the generic wrench or PDF file", () => {
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      expect(v.glow).toContain("hsl(");
    }
    expect(toolVisual("compress-image").gradient).not.toBe(toolVisual("jpg-to-png").gradient);
  });

  it("keeps PDF visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
  });
});

describe("Image Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free, PDF-free guide for all 60 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: generic(slug), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])];
        expect(g.steps.length, slug).toBeGreaterThanOrEqual(4);
        expect(g.faqs.length, slug).toBeGreaterThanOrEqual(6);
        expect(g.limits.length, slug).toBeGreaterThanOrEqual(4);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
          expect(s, slug).not.toMatch(/\bpdf\b/i);
        }
        if (locale === "kh") expect(g.steps[0], slug).toMatch(KHMER);
      }
    });
  }

  it("adds tool-specific advice where it matters", () => {
    const g = (slug: string, locale: "en" | "kh" = "en", def = generic(slug)) => buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: def, locale });
    expect(g("heic-to-jpg").faqs[0].q).toMatch(/HEIC/);
    expect(g("svg-to-png").limits.join(" ")).toMatch(/scripts/i);
    expect(g("watermark-image").limits.join(" ")).toMatch(/Khmer/);
    expect(g("watermark-image", "kh").limits.join(" ")).toMatch(KHMER);
    expect(g("change-image-dpi").faqs[0].a).toMatch(/pixels stay exactly the same/);
    expect(g("favicon-generator").faqs[0].a).toMatch(/favicon\.ico/);
    expect(g("jpg-to-png").limits.join(" ")).toMatch(/transparent/i);
  });

  it("explains how to start when a tool takes text instead of a file", () => {
    const def: ToolDefinitionJson = { files: null as never, options: [{ name: "data", label: "Base64 text or data URI", type: "textarea" }], output: "png|jpg|webp|gif" };
    const g = buildToolGuide({ tool: { name: "Base64 to Image", slug: "base64-to-image", strategy: "SERVER_PYTHON" }, definition: def, locale: "en" });
    expect(g.steps[0]).toContain("Base64 text or data URI");
    expect(g.steps[0]).not.toMatch(/drag|upload box/i);
  });

  it("mentions the ZIP only when several files can come back", () => {
    const one = buildToolGuide({ tool: { name: "Crop Image", slug: "crop-image", strategy: "SERVER_PYTHON" }, definition: { files: { label: "Image", accept: [".png"], min: 1, max: 1 }, options: [], output: "png" }, locale: "en" });
    const many = buildToolGuide({ tool: { name: "Blur Image", slug: "blur-image", strategy: "SERVER_PYTHON" }, definition: generic("blur-image"), locale: "en" });
    expect(one.steps.join(" ")).not.toMatch(/ZIP/);
    expect(many.steps.join(" ")).toMatch(/ZIP/);
    expect(one.limits.join(" ")).not.toMatch(/at a time/);
    expect(many.limits.join(" ")).toMatch(/up to 20 pictures at a time/);
  });

  it("leaves the PDF guide untouched", () => {
    const g = buildToolGuide({ tool: { name: "Merge PDF", slug: "merge-pdf", strategy: "SERVER_PYTHON" }, definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" }, locale: "en" });
    expect(g.limits.join(" ")).toMatch(/Password-protected/);
    expect(g.faqs.map((f) => f.q).join(" ")).not.toMatch(/original picture/);
  });
});

describe("backend image catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/image-tools.json");
  const run = existsSync(path) ? it : it.skip;

  run("matches the frontend's 60 image slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as { slug: string; name: string; khName: string; definition: ToolDefinitionJson }[];
    expect(catalog.map((c) => c.slug).sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.khName).toMatch(KHMER);
      for (const locale of ["en", "kh"] as const) {
        const g = buildToolGuide({ tool: { name: c.name, slug: c.slug, strategy: "SERVER_PYTHON" }, definition: c.definition, locale });
        expect(g.steps.length, c.slug).toBeGreaterThanOrEqual(4);
        expect(g.outputFormats.length, c.slug).toBeGreaterThan(0);
        for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(s, c.slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, c.slug).not.toContain("{{");
        }
      }
    }
  });
});

describe("Image Tools in the workspace", () => {
  const file = (name: string, type = "image/png") => new File([new Uint8Array(50)], name, { type });
  const LIMITS: PlanLimits = { maxFileMb: 15, maxPages: 50, batchEnabled: false, authenticated: false };

  it("accepts every image type (HEIC, SVG, ICO, TIFF, WebP...) and rejects a PDF", () => {
    const accept = [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif", ".heic", ".heif", ".svg", ".ico"];
    const seen: File[][] = [];
    render(<FileDropzone label="Images" accept={accept} max={20} files={[]} onChange={(f) => seen.push(f)} maxFileMb={15} />);
    const names = ["a.jpg", "b.PNG", "c.webp", "d.bmp", "e.tiff", "f.gif", "g.heic", "h.svg", "i.ico"];
    fireEvent.drop(screen.getByRole("button"), { dataTransfer: { files: names.map((n) => file(n)) } });
    expect(seen.at(-1)).toHaveLength(names.length);
    fireEvent.drop(screen.getByRole("button"), { dataTransfer: { files: [file("doc.pdf", "application/pdf")] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/doc\.pdf" is not supported/);
  });

  function detail(over: Partial<ToolDetail["definition"]>): ToolDetail {
    return {
      tool: { id: "1", code: "imgt_001", name: "Resize Image", slug: "resize-image", categorySlug: "image-tools", categoryName: "Image Tools", status: "READY", usable: true, featured: false },
      definition: { files: { label: "Image", accept: [".jpg", ".png"], min: 1, max: 1 }, options: [], output: "png", ...over },
      canonicalUrl: "https://x.test/resize-image", version: "1.0.0", related: [],
    };
  }
  const renderTool = (d: ToolDetail) => {
    const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits: LIMITS, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
    return render(<Provider store={store}><ToolWorkspace detail={d} /></Provider>);
  };

  it("shows the image options (select, number, colour, switch) with their defaults", () => {
    renderTool(detail({ options: [
      { name: "mode", label: "Resize by", type: "select", default: "pixels", options: [{ value: "pixels", label: "Pixels" }, { value: "percent", label: "Percent" }] },
      { name: "width", label: "Width (px)", type: "number", default: 1024, min: 1, max: 20000 },
      { name: "background", label: "Background colour", type: "color", default: "#ffffff" },
      { name: "keep_aspect", label: "Keep the original proportions", type: "boolean", default: true },
    ] }));
    expect(screen.getByRole("combobox", { name: "Resize by" })).toBeInTheDocument();
    expect(screen.getByLabelText("Width (px)")).toHaveValue(1024);
    expect(screen.getByLabelText(/Keep the original proportions/)).toBeChecked();
  });

  it("offers a text box and no upload for Base64 to Image", () => {
    renderTool(detail({ files: null as never, options: [{ name: "data", label: "Base64 text or data URI", type: "textarea", required: true }], output: "png|jpg|webp|gif" }));
    expect(screen.getByLabelText(/Base64 text or data URI/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /choose/i })).not.toBeInTheDocument();
  });

  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j1", tool: "compress-image", status: "COMPLETED", filename: "photo-compressed.zip", contentType: "application/zip", sizeBytes: 2048, downloadUrl: "/api/v1/public/jobs/j1/download?token=t", durationMs: 1200, createdAt: "2026-12-04T00:00:00Z", ...over });

  it.each([
    ["photo.png", "image/png"], ["bundle.zip", "application/zip"], ["image-metadata.json", "application/json"],
    ["encoded.txt", "text/plain"], ["favicon.ico", "image/x-icon"], ["photo.webp", "image/webp"],
  ])("offers a download for %s results", (filename, mime) => {
    render(<ResultPanel result={job({ filename, contentType: mime })} isJson={false} />);
    const link = screen.getByRole("link", { name: new RegExp(filename.replace(".", "\\."), "i") });
    expect(link).toHaveAttribute("download", filename);
    expect(link.getAttribute("href")).toContain("/api/v1/public/jobs/j1/download?token=t");
  });

  it("shows readable labels for image result details", () => {
    render(<ResultPanel result={job({ metaJson: JSON.stringify({ originalBytes: 204800, newBytes: 51200, savedPercent: 75, files: 3, dpi: 300, hasLocation: false }) })} isJson={false} />);
    for (const label of ["Size before", "Size after", "Saved (%)", "Files in ZIP", "DPI", "Contains a location"]) expect(screen.getByText(`${label}:`)).toBeInTheDocument();
    expect(screen.getByText("200.0 KB")).toBeInTheDocument();
    expect(screen.getByText("50.0 KB")).toBeInTheDocument();
  });
});
