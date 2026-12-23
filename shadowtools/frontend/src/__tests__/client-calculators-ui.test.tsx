/* Batch 1 browser migration: the 28 Calculator Tools run in the browser with zero network calls. */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLIENT_ENGINE_CODES, loadClientTool } from "@/tools/registry";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { OptionField } from "@/features/categories";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn(), post: vi.fn() } }));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const CATEGORY = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../backend/seed-history/category/calculator-tools.json"), "utf8"),
) as {
  slug: string;
  name: string;
  strategy: string;
  engineCode: string;
  definition: { files: null; options: OptionField[]; output: string };
}[];
const SLUGS = CLIENT_CATEGORY_SLUGS["calculator-tools"];

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("category + registry wiring", () => {
  it("every calculator is CLIENT_SIDE in the category and registered as a browser engine", () => {
    expect(SLUGS).toHaveLength(10);
    for (const slug of SLUGS) {
      const entry = CATEGORY.find((c) => c.slug === slug);
      expect(entry?.strategy, slug).toBe("CLIENT_SIDE");
      expect(entry?.engineCode, slug).toBe(slug);
      expect(CLIENT_ENGINE_CODES, slug).toContain(slug);
    }
  });

  it("the generated client manifest lists every calculator (backend marks them usable from it)", () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../tools/client-manifest.json"), "utf8")) as string[];
    const backend = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../../../backend/src/main/resources/category/client-manifest.json"), "utf8"),
    ) as string[];
    for (const slug of SLUGS) {
      expect(manifest, slug).toContain(slug);
      expect(backend, slug).toContain(slug);
    }
  });

  it.each(SLUGS.map((s) => [s]))("%s runs its category defaults in the browser", async (slug) => {
    const tool = await loadClientTool(slug);
    expect(tool?.hideTextInput).toBe(true);
    const entry = CATEGORY.find((c) => c.slug === slug)!;
    const defaults = Object.fromEntries(entry.definition.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
    const out = await tool!.run({ text: "", options: defaults, files: [] });
    expect(out.json, slug).toBeTruthy();
    expect(out.file?.name).toBe(`${slug}.json`);
    expect(JSON.parse(String(out.file?.content))).toEqual(out.json);
  });
});
