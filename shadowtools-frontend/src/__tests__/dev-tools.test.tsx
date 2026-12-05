import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { OptionsForm, defaultsFor } from "@/components/tools/options-form";
import { ResultPanel } from "@/components/tools/result-panel";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import type { JobResponse, OptionField, PlanLimits, ToolDefinitionJson, ToolDetail } from "@/types/catalog";
import { buildToolGuide } from "@/lib/tool-guide";
import { DEV_GROUPS, DEV_TOOL_SLUGS, devExtraKey, devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { toolVisual } from "@/lib/tool-visual";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({ axiosClient: { get } }));

const SLUGS = Object.values(DEV_GROUPS).flat();
const KHMER = /[ក-៿]/;
const textDef = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null as never,
  options: [{ name: "input", label: "JSON", type: "textarea", required: true, placeholder: "Paste your JSON here", example: '{"a":1}' }, { name: "indent", label: "Indentation", type: "select", default: "2", options: [{ value: "2", label: "2 spaces" }] }],
  output: "text",
  ...over,
});

describe("Developer Tools classification", () => {
  it("has exactly 68 unique slugs across six groups", () => {
    expect(SLUGS).toHaveLength(68);
    expect(new Set(SLUGS).size).toBe(68);
    expect(DEV_TOOL_SLUGS.size).toBe(68);
    expect(Object.fromEntries(Object.entries(DEV_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ data: 16, encoding: 12, security: 10, text: 12, web: 10, net: 8 });
  });

  it("never overlaps PDF or Image tools", () => {
    for (const slug of SLUGS) expect(imageGroupOf(slug), slug).toBeNull();
    expect(devGroupOf("merge-pdf")).toBeNull();
    expect(devGroupOf("jpg-to-png")).toBeNull();
    expect(devGroupOf("jwt-decoder")).toBe("encoding");
    expect(devExtraKey("jwt-decoder")).toBe("jwtDecoder");
  });
});

describe("Developer Tools icons", () => {
  it("gives every developer tool its own icon and a gradient from its group family", () => {
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
    }
    expect(toolVisual("json-formatter").gradient).not.toBe(toolVisual("hash-generator").gradient);
  });

  it("keeps PDF and image visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
    expect(toolVisual("compress-image").Icon).toBeTruthy();
  });
});

describe("Developer Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free, file-free guide for all 68 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: textDef({ output: slug === "qr-code-generator" ? "png|svg" : "text" }), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBeGreaterThanOrEqual(3);
        expect(g.faqs.length, slug).toBeGreaterThanOrEqual(4);
        expect(g.limits.length, slug).toBeGreaterThanOrEqual(4);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([]);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") { expect(g.steps[0], slug).toMatch(KHMER); expect(g.about, slug).toMatch(KHMER); }
      }
    });
  }

  it("adds tool-specific advice where it matters", () => {
    const g = (slug: string, locale: "en" | "kh" = "en") => buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: textDef(), locale });
    expect(g("jwt-decoder").limits.join(" ")).toMatch(/signature is NOT verified/);
    expect(g("jwt-decoder", "kh").limits.join(" ")).toMatch(/ហត្ថលេខា/);
    expect(g("regex-tester").limits.join(" ")).toMatch(/2 seconds/);
    expect(g("yaml-to-json").faqs[0].a).toMatch(/safe|plain data/i);
    expect(g("xml-to-json").limits.join(" ")).toMatch(/XXE/);
    expect(g("markdown-to-html").limits.join(" ")).toMatch(/javascript:/);
    expect(g("hash-generator").faqs[0].q).toMatch(/hash/i);
  });

  it("shows no file formats for text output and keeps PNG/SVG for the QR code", () => {
    const text = buildToolGuide({ tool: { name: "JSON Formatter", slug: "json-formatter", strategy: "SERVER_PYTHON" }, definition: textDef(), locale: "en" });
    expect(text.outputFormats).toEqual([]);
    expect(text.steps.join(" ")).toMatch(/Copy/);
    const qr = buildToolGuide({ tool: { name: "QR", slug: "qr-code-generator", strategy: "SERVER_PYTHON" }, definition: textDef({ output: "png|svg" }), locale: "en" });
    expect(qr.outputFormats).toEqual([".PNG", ".SVG"]);
    expect(qr.steps.join(" ")).toMatch(/Download/);
  });

  it("leaves the PDF and Image guides untouched", () => {
    const pdf = buildToolGuide({ tool: { name: "Merge PDF", slug: "merge-pdf", strategy: "SERVER_PYTHON" }, definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" }, locale: "en" });
    expect(pdf.limits.join(" ")).toMatch(/Password-protected/);
    const img = buildToolGuide({ tool: { name: "Crop", slug: "crop-image", strategy: "SERVER_PYTHON" }, definition: { files: { label: "Image", accept: [".png"], min: 1, max: 1 }, options: [], output: "png" }, locale: "en" });
    expect(img.faqs.map((f) => f.q).join(" ")).toMatch(/original picture/);
  });
});

describe("backend developer catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/developer-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 68 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug).sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_dev");
      expect(c.status).toBe("READY");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.definition.files, c.slug).toBeNull();
      expect(["text", "png|svg"]).toContain(c.definition.output);
      for (const f of c.definition.options) {
        expect(f.label.length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if ((f.type === "textarea" || f.type === "text") && f.required) expect(f.example ?? f.default, `${c.slug}.${f.name}`).toBeTruthy();
      }
      for (const locale of ["en", "kh"] as const) {
        const g = buildToolGuide({ tool: { name: c.name, slug: c.slug, strategy: "SERVER_PYTHON" }, definition: c.definition, locale });
        expect(g.steps.length, c.slug).toBeGreaterThanOrEqual(3);
        for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(s, c.slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, c.slug).not.toContain("{{");
        }
      }
    }
  });
});

describe("Developer Tools options form", () => {
  const fields: OptionField[] = [
    { name: "input", label: "JSON", type: "textarea", required: true, placeholder: "Paste your JSON here", example: '{"a":1}', rows: 10 },
    { name: "secret", label: "Secret", type: "password", example: "demo-secret" },
    { name: "indent", label: "Indentation", type: "select", default: "2", options: [{ value: "2", label: "2 spaces" }, { value: "4", label: "4 spaces" }] },
  ];

  function Harness() {
    const [v, setV] = (require("react") as typeof import("react")).useState(defaultsFor(fields));
    return <OptionsForm fields={fields} values={v} onChange={setV} />;
  }

  it("shows the field's own placeholder and fills the example on request", () => {
    render(<Harness />);
    const box = screen.getByLabelText(/JSON/) as HTMLTextAreaElement;
    expect(box).toHaveAttribute("placeholder", "Paste your JSON here");
    expect(box).toHaveAttribute("rows", "10");
    expect(box).toHaveAttribute("spellcheck", "false");
    fireEvent.click(screen.getAllByRole("button", { name: /try an example/i })[0]);
    expect(box.value).toBe('{"a":1}');
  });

  it("keeps passwords masked and never auto-completes them", () => {
    render(<Harness />);
    const pw = screen.getByLabelText("Secret");
    expect(pw).toHaveAttribute("type", "password");
    expect(pw).toHaveAttribute("autocomplete", "off");
  });
});

describe("Developer Tools in the workspace", () => {
  const LIMITS: PlanLimits = { maxFileMb: 15, maxPages: 50, batchEnabled: false, authenticated: false };
  const detail = (over: Partial<ToolDetail["definition"]> = {}): ToolDetail => ({
    tool: { id: "1", code: "devt_001", name: "JSON Formatter", slug: "json-formatter", categorySlug: "developer-tools", categoryName: "Developer Tools", status: "READY", usable: true, featured: false },
    definition: textDef(over), canonicalUrl: "https://x.test/json-formatter", version: "1.0.0", related: [],
  });
  const renderTool = (d: ToolDetail) => {
    const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits: LIMITS, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
    return render(<Provider store={store}><ToolWorkspace detail={d} /></Provider>);
  };

  it("shows a text box, no upload area and no PDF-style limits line", () => {
    renderTool(detail());
    expect(screen.getByLabelText(/JSON/)).toBeInTheDocument();
    expect(screen.queryByText(/pages/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/drop/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
  });

  it("enables Run after typing and explains what is missing before", () => {
    renderTool(detail());
    expect(screen.getByText("JSON is required")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/JSON/), { target: { value: '{"a":1}' } });
    expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
  });
});

describe("Developer Tools results", () => {
  const job = (over: Partial<JobResponse> = {}): JobResponse => ({ id: "j1", tool: "json-formatter", status: "COMPLETED", filename: "result.json", contentType: "application/json", sizeBytes: 12, downloadUrl: "/api/v1/public/jobs/j1/download?token=t", durationMs: 300, createdAt: "2026-12-04T00:00:00Z", ...over });

  beforeEach(() => {
    get.mockReset();
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it("shows the text result in a code block with Copy and Download", async () => {
    get.mockResolvedValue({ data: '{\n  "a": 1\n}' });
    render(<ResultPanel result={job()} isJson={false} isText />);
    const pre = await screen.findByTestId("text-result");
    expect(pre.tagName).toBe("PRE");
    expect(pre.textContent).toBe('{\n  "a": 1\n}');
    const dl = screen.getByRole("link", { name: /download/i });
    expect(dl).toHaveAttribute("download", "result.json");
    expect(dl.getAttribute("href")).toContain("/api/v1/public/jobs/j1/download?token=t");
    fireEvent.click(screen.getByRole("button", { name: /copy/i }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('{\n  "a": 1\n}'));
    expect(await screen.findByRole("button", { name: /copied/i })).toBeInTheDocument();
  });

  it("never turns HTML or script results into DOM", async () => {
    get.mockResolvedValue({ data: '<script>window.__pwned = 1</script><img src=x onerror="window.__pwned=1">' });
    const { container } = render(<ResultPanel result={job({ filename: "result.html" })} isJson={false} isText />);
    const pre = await screen.findByTestId("text-result");
    expect(pre.textContent).toContain("<script>window.__pwned = 1</script>");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it("explains a load failure instead of showing an empty box", async () => {
    get.mockRejectedValue(new Error("boom"));
    render(<ResultPanel result={job()} isJson={false} isText />);
    expect(await screen.findByText(/could not be loaded/i)).toBeInTheDocument();
  });

  it("previews a QR code picture in an <img> and offers the download", () => {
    render(<ResultPanel result={job({ tool: "qr-code-generator", filename: "qr-code.png", contentType: "image/png" })} isJson={false} />);
    expect(screen.getByRole("img", { name: "qr-code.png" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /qr-code\.png/i })).toHaveAttribute("download", "qr-code.png");
  });

  it("keeps the PDF result panel working", () => {
    render(<ResultPanel result={job({ tool: "merge-pdf", filename: "merged.pdf", contentType: "application/pdf" })} isJson={false} />);
    expect(screen.getByRole("link", { name: /merged\.pdf/i })).toHaveAttribute("download", "merged.pdf");
    expect(screen.queryByTestId("text-result")).not.toBeInTheDocument();
  });
});
