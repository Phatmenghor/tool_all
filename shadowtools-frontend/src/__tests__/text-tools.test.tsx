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
    tool: { id: "1", code: "text_001", name: "Remove Extra Spaces", slug: "remove-extra-spaces", categorySlug: "text-tools", categoryName: "Text Tools", status: "READY", usable: true },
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
