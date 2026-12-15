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
import { IMAGE_GROUPS, IMAGE_TOOL_SLUGS, imageExtraKey, imageGroupOf } from "@/lib/image-tools";
import { IMAGE_ENGINES } from "@/tools/client/image";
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
  it("has exactly 16 curated slugs across six groups", () => {
    expect(SLUGS).toHaveLength(16);
    expect(new Set(SLUGS).size).toBe(16);
    expect(IMAGE_TOOL_SLUGS.size).toBe(16);
    expect(Object.fromEntries(Object.entries(IMAGE_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ convert: 9, compress: 1, geometry: 2, filters: 1, privacy: 2, compose: 1 });
  });

  it("does not touch PDF slugs", () => {
    expect(imageGroupOf("merge-pdf")).toBeNull();
    expect(imageGroupOf("jpg-to-pdf")).toBeNull();
    expect(imageGroupOf("compress-pdf")).toBeNull();
    expect(imageGroupOf("jpg-to-png")).toBe("convert");
    expect(imageGroupOf("image-editor")).toBe("filters");
  });

  it("builds camelCase keys for per-tool extras", () => {
    expect(imageExtraKey("svg-to-png")).toBe("svgToPng");
    expect(imageExtraKey("image-collage-maker")).toBe("imageCollageMaker");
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
      tool: { id: "1", code: "imgt_001", name: "Resize Image", slug: "resize-image", categorySlug: "image-tools", categoryName: "Image Tools", status: "READY", usable: true },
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
    expect(screen.getByLabelText("Width (px)")).toHaveValue(null);
    expect(screen.getByLabelText("Width (px)")).toHaveAttribute("placeholder", "Default: 1024");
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
    const link = screen.getByRole("link", { name: /^download/i });
    expect(link).toHaveAttribute("download", filename);
    expect(link.getAttribute("href")).toContain("/api/v1/public/jobs/j1/download?token=t");
  });

  it("shows readable labels for image result details", () => {
    render(<ResultPanel result={job({ metaJson: JSON.stringify({ originalBytes: 204800, newBytes: 51200, savedPercent: 75, files: 3, dpi: 300, hasLocation: false }) })} isJson={false} />);
    for (const label of ["Size before", "Size after", "DPI", "Contains a location"]) expect(screen.getByText(`${label}:`)).toBeInTheDocument();
    // the key numbers are chips now, not raw "Saved (%): 75" / "Files in ZIP: 3" text
    expect(screen.getByText("Saved 75%")).toBeInTheDocument();
    expect(screen.getByText("3 files")).toBeInTheDocument();
    expect(screen.getByText("200.0 KB")).toBeInTheDocument();
    expect(screen.getByText("50.0 KB")).toBeInTheDocument();
  });

  it("keeps strict per-tool image extensions in the catalog and rejects mismatched image formats in engines", async () => {
    const catalogPath = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/image-tools.json");
    if (existsSync(catalogPath)) {
      const catalog = JSON.parse(readFileSync(catalogPath, "utf8")) as Array<{
        slug: string;
        definition?: { files?: { accept?: string[] } | null };
      }>;
      const allowedImageExts = new Set([".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif", ".heic", ".heif", ".svg", ".ico"]);
      expect(catalog).toHaveLength(16);
      for (const tool of catalog) {
        const accept = tool.definition?.files?.accept ?? [];
        expect(accept.length, tool.slug).toBeGreaterThan(0);
        expect(accept, tool.slug).not.toContain("*");
        for (const ext of accept) {
          expect(allowedImageExts.has(ext), `${tool.slug} -> ${ext}`).toBe(true);
        }
      }
      const bySlug = Object.fromEntries(catalog.map((t) => [t.slug, t.definition?.files?.accept ?? []]));
      expect(bySlug["jpg-to-png"]).toEqual([".jpg", ".jpeg"]);
      expect(bySlug["png-to-jpg"]).toEqual([".png"]);
      expect(bySlug["webp-to-png"]).toEqual([".webp"]);
      expect(bySlug["heic-to-jpg"]).toEqual([".heic", ".heif"]);
      expect(bySlug["svg-to-png"]).toEqual([".svg"]);
      expect(bySlug["compress-image"]).toEqual([".jpg", ".jpeg", ".png", ".webp"]);
    }

    await expect(IMAGE_ENGINES["jpg-to-png"]({ text: "", options: {}, files: [file("wrong.png", "image/png")] })).rejects.toMatchObject({ code: "UNSUPPORTED_TYPE" });
    await expect(IMAGE_ENGINES["png-to-jpg"]({ text: "", options: {}, files: [file("wrong.jpg", "image/jpeg")] })).rejects.toMatchObject({ code: "UNSUPPORTED_TYPE" });
    await expect(IMAGE_ENGINES["webp-to-png"]({ text: "", options: {}, files: [file("wrong.png", "image/png")] })).rejects.toMatchObject({ code: "UNSUPPORTED_TYPE" });
    await expect(IMAGE_ENGINES["compress-image"]({ text: "", options: {}, files: [file("wrong.bmp", "image/bmp")] })).rejects.toMatchObject({ code: "UNSUPPORTED_TYPE" });
  });
});
