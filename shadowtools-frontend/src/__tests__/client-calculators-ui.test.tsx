/* Batch 1 browser migration: the 28 Calculator Tools run in ClientToolWorkspace with zero network calls,
 * required (*) fields block running, and the answer is shown with the same KeyValueReport as server reports. */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { CLIENT_ENGINE_CODES, loadClientTool } from "@/tools/registry";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { OptionField, ToolDetail } from "@/types/catalog";
import { axiosClient } from "@/utils/axios";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn(), post: vi.fn() } }));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const CATALOG = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/calculator-tools.json"), "utf8"),
) as { slug: string; name: string; strategy: string; engineCode: string; definition: { files: null; options: OptionField[]; output: string } }[];
const SLUGS = CLIENT_CATEGORY_SLUGS["calculator-tools"];

const detail = (slug: string, override: Partial<OptionField>[] = []): ToolDetail => {
  const entry = CATALOG.find((c) => c.slug === slug)!;
  const options = entry.definition.options.map((o) => ({ ...o, ...(override.find((x) => x.name === o.name) ?? {}) }));
  return {
    tool: { id: slug, code: slug, name: entry.name, slug, categorySlug: "calculator-tools", categoryName: "Calculator", status: "READY", usable: true, strategy: "CLIENT_SIDE", engineCode: slug },
    definition: { ...entry.definition, options },
    canonicalUrl: `http://x/${slug}`,
    version: "1",
    related: [],
  } as unknown as ToolDetail;
};

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("catalog + registry wiring", () => {
  it("every calculator is CLIENT_SIDE in the catalog and registered as a browser engine", () => {
    expect(SLUGS).toHaveLength(28);
    for (const slug of SLUGS) {
      const entry = CATALOG.find((c) => c.slug === slug);
      expect(entry?.strategy, slug).toBe("CLIENT_SIDE");
      expect(entry?.engineCode, slug).toBe(slug);
      expect(CLIENT_ENGINE_CODES, slug).toContain(slug);
    }
  });

  it("the generated client manifest lists every calculator (backend marks them usable from it)", () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../tools/client-manifest.json"), "utf8")) as string[];
    const backend = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/client-manifest.json"), "utf8"),
    ) as string[];
    for (const slug of SLUGS) {
      expect(manifest, slug).toContain(slug);
      expect(backend, slug).toContain(slug);
    }
  });

  it.each(SLUGS.map((s) => [s]))("%s runs its catalog defaults in the browser", async (slug) => {
    const tool = await loadClientTool(slug);
    expect(tool?.hideTextInput).toBe(true);
    const entry = CATALOG.find((c) => c.slug === slug)!;
    const defaults = Object.fromEntries(entry.definition.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
    const extra: Record<string, Record<string, unknown>> = {
      "average-statistics-calculator": { numbers: "4 8 15 16 23 42" },
      "gpa-grade-calculator": { courses: "Math, A, 3\nPhysics, B+, 4" },
      "time-duration-calculator": {},
    };
    const out = await tool!.run({ text: "", options: { ...defaults, ...(extra[slug] ?? {}) }, files: [] });
    expect(out.json, slug).toBeTruthy();
    expect(out.file?.name).toBe(`${slug}.json`);
    expect(JSON.parse(String(out.file?.content))).toEqual(out.json);
  });
});

describe("ClientToolWorkspace with a calculator", () => {
  it("ToolWorkspace routes a CLIENT_SIDE calculator to the browser workspace (no upload, no server job)", async () => {
    const store = configureStore({
      reducer: { account: accountReducer },
      preloadedState: { account: { limits: { maxFileMb: 15, maxPages: 50, batchEnabled: false, authenticated: false }, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } },
    });
    render(<Provider store={store}><ToolWorkspace detail={detail("percentage-calculator")} /></Provider>);
    expect(await screen.findByText(/Runs locally in your browser/)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: /run/i }));
    const report = await screen.findByTestId("client-report");
    expect(report).toHaveTextContent("30");
    expect(axiosClient.post).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("required (*) fields show the asterisk, block Run and explain why", async () => {
    render(<ClientToolWorkspace detail={detail("average-statistics-calculator")} />);
    const run = await screen.findByRole("button", { name: /run/i });
    await waitFor(() => expect(screen.getByTestId("submit-hint")).toHaveTextContent(/is required/));
    expect(run).toBeDisabled();
    const label = screen.getByText((_, el) => el?.tagName === "LABEL" && /\*/.test(el.textContent ?? "") && el.getAttribute("for") === "opt-numbers");
    expect(label).toBeInTheDocument();
    fireEvent.change(document.getElementById("opt-numbers")!, { target: { value: "2 4 4 4 5 5 7 9" } });
    await waitFor(() => expect(run).toBeEnabled());
    fireEvent.click(run);
    const report = await screen.findByTestId("client-report");
    expect(within(report).getAllByText("5").length).toBeGreaterThan(0); // mean
    expect(axiosClient.post).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("shows the worker's exact validation message when the maths is impossible", async () => {
    render(<ClientToolWorkspace detail={detail("quadratic-equation-solver", [{ name: "a", default: 0 }])} />);
    fireEvent.click(await screen.findByRole("button", { name: /run/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("a cannot be 0. With a = 0 the equation is a straight line, not a quadratic.");
  });

  it("uses only shared controls: no raw <button>/<input>/<textarea> outside the shared components", async () => {
    const { container } = render(<ClientToolWorkspace detail={detail("loan-emi-calculator")} />);
    await screen.findByRole("button", { name: /run/i });
    for (const input of container.querySelectorAll("input:not([type=hidden]), button[role=combobox]")) {
      expect(input.className, input.outerHTML.slice(0, 80)).toMatch(/h-10|h-4|size-4|sr-only/);
    }
  });
});
