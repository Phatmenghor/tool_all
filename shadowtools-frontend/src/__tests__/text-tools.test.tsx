import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { useState } from "react";
import { OptionsForm, defaultsFor } from "@/components/tools/options-form";
import { ResultPanel } from "@/components/tools/result-panel";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { CategoryIcon } from "@/components/site/category-icon";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import type { JobResponse, OptionField, PlanLimits, ToolDefinitionJson, ToolDetail } from "@/types/catalog";
import { buildToolGuide } from "@/lib/tool-guide";
import { DEV_TOOL_SLUGS, devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { TEXT_GROUPS, TEXT_TOOL_SLUGS, textExtraKey, textGroupOf } from "@/lib/text-tools";
import { toolVisual } from "@/lib/tool-visual";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({ axiosClient: { get } }));

const SLUGS = Object.values(TEXT_GROUPS).flat();
const KHMER = /[ក-៿]/;
const textDef = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null as never,
  options: [
    { name: "input", label: "Text", type: "textarea", required: true, placeholder: "Paste text with extra spaces here", example: "a    b", rows: 8 },
    { name: "trimLines", label: "Trim spaces at the start and end of every line", type: "boolean", default: true },
  ],
  output: "text",
  ...over,
});

describe("Text Tools classification", () => {
  it("has exactly 30 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(30);
    expect(new Set(SLUGS).size).toBe(30);
    expect(TEXT_TOOL_SLUGS.size).toBe(30);
    expect(Object.fromEntries(Object.entries(TEXT_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ clean: 8, lines: 8, extract: 7, transform: 7 });
  });

  it("never overlaps PDF, Image or Developer tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(DEV_TOOL_SLUGS.has(slug), slug).toBe(false);
    }
    expect(textGroupOf("merge-pdf")).toBeNull();
    expect(textGroupOf("jpg-to-png")).toBeNull();
    expect(textGroupOf("json-formatter")).toBeNull();
    expect(textGroupOf("word-frequency-counter")).toBe("extract");
    expect(textExtraKey("word-frequency-counter")).toBe("wordFrequencyCounter");
    expect(textExtraKey("rot13-caesar-cipher")).toBe("rot13CaesarCipher");
  });
});

describe("Text Tools icons", () => {
  it("gives every text tool its own icon and a gradient from its group family", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(25);
    expect(toolVisual("remove-extra-spaces").gradient).not.toBe(toolVisual("extract-emails").gradient);
  });

  it("keeps PDF, Image and Developer visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
    expect(toolVisual("compress-image").Icon).toBeTruthy();
    expect(toolVisual("json-formatter").Icon).toBeTruthy();
    expect(toolVisual("json-formatter").gradient).not.toBe(toolVisual("reverse-text").gradient);
  });

  it("shows the Text Tools category with its own icon", () => {
    const { container } = render(<CategoryIcon name="Type" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-type");
  });
});

describe("Text Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free, file-free guide with a tool-specific note for all 30 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: textDef(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);        // tool note + 2 group notes + size + local
        expect(g.faqs.length, slug).toBe(5);          // tool question + 2 group questions + private + error
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([]);
        expect(g.outputFormats, slug).toEqual([]);
        expect(g.clientSide, slug).toBe(false);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") {
          expect(g.steps[0], slug).toMatch(KHMER);
          expect(g.about, slug).toMatch(KHMER);
          expect(g.limits[0], slug).toMatch(KHMER);
          expect(g.faqs[0].q, slug).toMatch(KHMER);
          expect(g.privacy, slug).toMatch(KHMER);
        }
      }
    });
  }

  it("speaks about text, not documents or developers", () => {
    const g = buildToolGuide({ tool: { name: "Remove Extra Spaces", slug: "remove-extra-spaces", strategy: "SERVER_PYTHON" }, definition: textDef(), locale: "en" });
    expect(g.steps[0]).toMatch(/Paste or type your text/);
    expect(g.steps.join(" ")).toMatch(/Copy/);
    expect(g.limits.join(" ")).not.toMatch(/JWT|YAML|XXE|PDF/);
    expect(g.privacy).toMatch(/not stored/);
    expect(g.faqs.map((f) => f.q).join(" ")).not.toMatch(/PDF|JSON|image/i);
  });

  it("adds tool-specific advice where it matters", () => {
    const g = (slug: string, locale: "en" | "kh" = "en") => buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: textDef(), locale });
    expect(g("find-and-replace-text").limits.join(" ")).toMatch(/200,000 characters/);
    expect(g("find-and-replace-text").faqs[0].a).toMatch(/\\1/);
    expect(g("text-repeater").limits.join(" ")).toMatch(/10,000 times/);
    expect(g("text-repeater", "kh").limits.join(" ")).toMatch(/10,000/);
    expect(g("normalize-unicode-text").limits.join(" ")).toMatch(/Khmer/);
    expect(g("word-frequency-counter").limits.join(" ")).toMatch(/Khmer is written without spaces/);
    expect(g("rot13-caesar-cipher").limits.join(" ")).toMatch(/never use them for secrets/);
    expect(g("rot13-caesar-cipher", "kh").limits.join(" ")).toMatch(/រក្សាសម្ងាត់/);
    expect(g("random-text-picker").faqs[0].q).toMatch(/random/i);
    expect(g("extract-phone-numbers").faqs[0].a).toMatch(/never calls/);
    expect(g("text-readability-analyzer").faqs[0].q).toMatch(/Flesch/);
  });

  it("leaves the PDF, Image and Developer guides untouched", () => {
    const pdf = buildToolGuide({ tool: { name: "Merge PDF", slug: "merge-pdf", strategy: "SERVER_PYTHON" }, definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" }, locale: "en" });
    expect(pdf.limits.join(" ")).toMatch(/Password-protected/);
    const img = buildToolGuide({ tool: { name: "Crop", slug: "crop-image", strategy: "SERVER_PYTHON" }, definition: { files: { label: "Image", accept: [".png"], min: 1, max: 1 }, options: [], output: "png" }, locale: "en" });
    expect(img.faqs.map((f) => f.q).join(" ")).toMatch(/original picture/);
    const dev = buildToolGuide({ tool: { name: "JWT Decoder", slug: "jwt-decoder", strategy: "SERVER_PYTHON" }, definition: textDef(), locale: "en" });
    expect(dev.limits.join(" ")).toMatch(/signature is NOT verified/);
    expect(dev.faqs.map((f) => f.q).join(" ")).toMatch(/Is my text stored or shared/);
  });
});

describe("backend text catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/text-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 30 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug)).toEqual(SLUGS);
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_text");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      expect(c.definition.files, c.slug).toBeNull();
      expect(c.definition.output, c.slug).toBe("text");
      const main = c.definition.options[0];
      expect(main.name, c.slug).toBe("input");
      expect(main.type, c.slug).toBe("textarea");
      expect(main.placeholder, c.slug).toBeTruthy();
      expect(main.example, c.slug).toBeTruthy();
      expect(main.rows, c.slug).toBeGreaterThanOrEqual(4);
      for (const f of c.definition.options) {
        expect(f.label.length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if ((f.type === "textarea" || f.type === "text") && f.required) expect(f.example ?? f.default, `${c.slug}.${f.name}`).toBeTruthy();
        if (f.type === "select") expect((f.options ?? []).length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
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

describe("Text Tools options form", () => {
  const fields: OptionField[] = [
    { name: "input", label: "Text", type: "textarea", required: true, placeholder: "Paste text with extra spaces here", example: "a    b", rows: 8 },
    { name: "mode", label: "Mode", type: "select", default: "all", options: [{ value: "all", label: "All" }, { value: "collapse", label: "Collapse" }] },
  ];

  function Harness() {
    const [v, setV] = useState(defaultsFor(fields));
    return <OptionsForm fields={fields} values={v} onChange={setV} />;
  }

  it("shows the field's own placeholder and fills the example on request", () => {
    render(<Harness />);
    const box = screen.getByLabelText(/Text/) as HTMLTextAreaElement;
    expect(box).toHaveAttribute("placeholder", "Paste text with extra spaces here");
    expect(box).toHaveAttribute("rows", "8");
    fireEvent.click(screen.getAllByRole("button", { name: /try an example/i })[0]);
    expect(box.value).toBe("a    b");
  });
});

describe("Text Tools in the workspace", () => {
  const LIMITS: PlanLimits = { maxFileMb: 15, maxPages: 50, batchEnabled: false, authenticated: false };
  const detail = (over: Partial<ToolDetail["definition"]> = {}): ToolDetail => ({
    tool: { id: "1", code: "text_001", name: "Remove Extra Spaces", slug: "remove-extra-spaces", categorySlug: "text-tools", categoryName: "Text Tools", status: "READY", usable: true, featured: false },
    definition: textDef(over), canonicalUrl: "https://x.test/remove-extra-spaces", version: "1.0.0", related: [],
  });
  const renderTool = (d: ToolDetail) => {
    const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits: LIMITS, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
    return render(<Provider store={store}><ToolWorkspace detail={d} /></Provider>);
  };

  it("shows a text box with Run, no upload area and no PDF-style limits line", () => {
    renderTool(detail());
    expect(screen.getByLabelText(/Text/)).toBeInTheDocument();
    expect(screen.queryByText(/pages/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/drop/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
  });

  it("enables Run after typing and explains what is missing before", () => {
    renderTool(detail());
    expect(screen.getByText("Text is required")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Text/), { target: { value: "a    b" } });
    expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
  });

  it("needs both lists before a two-box tool can run", () => {
    const two: Partial<ToolDefinitionJson> = {
      options: [
        { name: "input", label: "List A", type: "textarea", required: true, placeholder: "First list", example: "a\nb", rows: 7 },
        { name: "listB", label: "List B", type: "textarea", required: true, placeholder: "Second list", example: "b\nc", rows: 7 },
      ],
    };
    renderTool(detail(two));
    fireEvent.change(screen.getByLabelText(/List A/), { target: { value: "a" } });
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/List B/), { target: { value: "b" } });
    expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
  });
});

describe("Text Tools results", () => {
  const job = (over: Partial<JobResponse> = {}): JobResponse => ({ id: "j1", tool: "remove-extra-spaces", status: "COMPLETED", filename: "result.txt", contentType: "text/plain", sizeBytes: 3, downloadUrl: "/api/v1/public/jobs/j1/download?token=t", durationMs: 120, createdAt: "2026-12-04T00:00:00Z", ...over });

  beforeEach(() => {
    get.mockReset();
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it("shows the text result in a code block with Copy and Download", async () => {
    get.mockResolvedValue({ data: "a b\nsecond line" });
    render(<ResultPanel result={job()} isJson={false} isText />);
    const pre = await screen.findByTestId("text-result");
    expect(pre.tagName).toBe("PRE");
    expect(pre.textContent).toBe("a b\nsecond line");
    const dl = screen.getByRole("link", { name: /download/i });
    expect(dl).toHaveAttribute("download", "result.txt");
    fireEvent.click(screen.getByRole("button", { name: /copy/i }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith("a b\nsecond line"));
  });

  it("keeps Khmer and fancy Unicode results exactly as the server sent them", async () => {
    const sample = "សួស្តី 𝐇𝐞𝐥𝐥𝐨 ɐq ① Ⓐ";
    get.mockResolvedValue({ data: sample });
    render(<ResultPanel result={job({ tool: "fancy-unicode-text" })} isJson={false} isText />);
    expect((await screen.findByTestId("text-result")).textContent).toBe(sample);
  });

  it("shows a JSON result from the word counter as text too", async () => {
    get.mockResolvedValue({ data: '{\n  "totalWords": 3\n}' });
    render(<ResultPanel result={job({ tool: "word-frequency-counter", filename: "result.json", contentType: "application/json" })} isJson={false} isText />);
    expect((await screen.findByTestId("text-result")).textContent).toContain('"totalWords": 3');
    expect(screen.getByRole("link", { name: /download/i })).toHaveAttribute("download", "result.json");
  });

  it("never turns HTML or script results into DOM", async () => {
    get.mockResolvedValue({ data: '<script>window.__pwned = 1</script><img src=x onerror="window.__pwned=1">' });
    const { container } = render(<ResultPanel result={job()} isJson={false} isText />);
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
});
