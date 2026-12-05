import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultPanel } from "@/components/tools/result-panel";
import { CategoryIcon } from "@/components/site/category-icon";
import type { JobResponse, ToolDefinitionJson } from "@/types/catalog";
import { buildToolGuide } from "@/lib/tool-guide";
import { devGroupOf } from "@/lib/dev-tools";
import { fileGroupOf } from "@/lib/file-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { officeGroupOf } from "@/lib/office-tools";
import { dataGroupOf } from "@/lib/data-tools";
import { qrGroupOf } from "@/lib/qr-tools";
import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { RANDOM_GROUPS, RANDOM_TOOL_SLUGS, randomExtraKey, randomGroupOf } from "@/lib/random-tools";
import { toolVisual } from "@/lib/tool-visual";
import { axiosClient } from "@/utils/axios";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(RANDOM_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null,
  options: [{ name: "count", label: "How many", type: "number", default: 5, min: 1, max: 100 }],
  output: "json",
  ...over,
});

describe("Random & Generator Tools classification", () => {
  it("has exactly 26 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(26);
    expect(new Set(SLUGS).size).toBe(26);
    expect(RANDOM_TOOL_SLUGS.size).toBe(26);
    expect(Object.fromEntries(Object.entries(RANDOM_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ tokens: 6, identities: 6, games: 7, qa: 7 });
  });

  it("never overlaps any other suite, including the older random-number and password tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
      expect(fileGroupOf(slug), slug).toBeNull();
      expect(officeGroupOf(slug), slug).toBeNull();
      expect(dataGroupOf(slug), slug).toBeNull();
      expect(qrGroupOf(slug), slug).toBeNull();
      expect(calcGroupOf(slug), slug).toBeNull();
      expect(timeGroupOf(slug), slug).toBeNull();
      expect(unitGroupOf(slug), slug).toBeNull();
    }
    for (const old of ["random-number-generator", "uuid-generator", "ulid-generator", "password-generator", "random-text-picker", "merge-pdf"]) expect(randomGroupOf(old), old).toBeNull();
    expect(randomGroupOf("guid-generator")).toBe("tokens");
    expect(randomGroupOf("fake-profile-generator")).toBe("identities");
    expect(randomGroupOf("dice-roller")).toBe("games");
    expect(randomGroupOf("weighted-random-selector")).toBe("qa");
    expect(randomExtraKey("guid-generator")).toBe("guidGenerator");
    expect(randomExtraKey("random-company-brand-name-generator")).toBe("randomCompanyBrandNameGenerator");
  });
});

describe("Random & Generator Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(24);
    expect(toolVisual("guid-generator").gradient).not.toBe(toolVisual("dice-roller").gradient);
  });

  it("keeps other suites' visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("password-generator").Icon).toBeTruthy();
    expect(toolVisual("length-distance-converter").Icon).toBeTruthy();
  });

  it("shows the Random & Generator category with the dice icon", () => {
    const { container } = render(<CategoryIcon name="Dices" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-dices");
  });
});

describe("Random & Generator Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 26 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);
        expect(g.faqs.length, slug).toBe(5);
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([]);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") for (const s of [g.steps[1], g.about, g.limits[0], g.faqs[0].q, g.faqs[0].a, g.privacy]) expect(s, slug).toMatch(KHMER);
      }
    });
  }

  it("adds each tool's own limit and question to the guide", () => {
    const en = JSON.parse(readFileSync(resolve(__dirname, "../i18n/messages/en.json"), "utf8")) as { guide: { random: { x: Record<string, { limit: string; q: string; a: string }> } } };
    const questions = new Set<string>();
    for (const slug of SLUGS) {
      const x = en.guide.random.x[randomExtraKey(slug)];
      expect(x, slug).toBeTruthy();
      const g = buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
      expect(g.limits, slug).toContain(x.limit);
      expect(g.faqs.map((f) => f.q), slug).toContain(x.q);
      expect(g.faqs.find((f) => f.q === x.q)?.a, slug).toBe(x.a);
      questions.add(x.q);
    }
    expect(questions.size).toBe(26);
  });

  it("says synthetic data is invented and secure random is never seeded", () => {
    const g = buildToolGuide({ tool: { name: "Fake Profile Generator", slug: "fake-profile-generator", strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
    expect(g.about).toMatch(/invented/i);
    const t = buildToolGuide({ tool: { name: "API Key Generator", slug: "api-key-secret-generator", strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
    expect(t.limits.join(" ")).toMatch(/no seed/i);
  });
});

describe("Random & Generator Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "random-color-generator", status: "SUCCEEDED", filename: "r.json", downloadUrl: "/d/1", ...over }) as JobResponse;

  it("shows colour swatches next to HEX codes, a headline and readable column names", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: { answer: "#1E90FF", count: 2, randomness: "Cryptographically secure (secrets.SystemRandom)", colors: [{ no: 1, hex: "#1E90FF", rgb: "rgb(30, 144, 255)", nearestName: "blue" }, { no: 2, hex: "#FF8800", rgb: "rgb(255, 136, 0)", nearestName: "orange" }] },
    });
    render(<ResultPanel result={job({})} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("#1E90FF");
    expect(screen.getAllByTestId("color-swatch")).toHaveLength(2);
    expect(screen.getByRole("columnheader", { name: "HEX" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Nearest name" })).toBeTruthy();
    expect(screen.getByText("Randomness")).toBeTruthy();
  });

  it("shows lists and JSON profiles as copyable text, and teams as a table", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: { answer: "2 teams of 3-4", allValues: "a@example.com\nb@example.com", profilesJson: "[\n  { \"name\": \"Dara\" }\n]", teamsTable: [{ team: "Team 1", size: 3, members: "A, B, C" }, { team: "Team 2", size: 4, members: "D, E, F, G" }] },
    });
    render(<ResultPanel result={job({ tool: "random-team-generator" })} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("2 teams");
    const blocks = screen.getAllByTestId("copy-block");
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toHaveTextContent("a@example.com");
    expect(blocks[0]).toHaveTextContent("b@example.com");
    expect(screen.getByText("Profiles JSON")).toBeTruthy();
    expect(screen.getByText("All values")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Members" })).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: /copy/i }).length).toBeGreaterThanOrEqual(2);
  });

  it("writes IP, MAC, PIN and API as acronyms", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "192.0.2.1", ipVersion: "IPv4", macType: "local", pinLength: 6, apiKeyBits: 256 } });
    render(<ResultPanel result={job({ tool: "random-ip-address-generator" })} isJson isText={false} />);
    expect(await screen.findByText("IP version")).toBeTruthy();
    expect(screen.getByText("MAC type")).toBeTruthy();
    expect(screen.getByText("PIN length")).toBeTruthy();
    expect(screen.getByText("API key bits")).toBeTruthy();
  });

  it("does not turn hex-looking text into swatches for other suites", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "x", rows: [{ colour: "#112233" }] } });
    render(<ResultPanel result={job({ tool: "validate-csv-structure" })} isJson isText={false} />);
    expect(await screen.findByText("#112233")).toBeTruthy();
    expect(screen.queryByTestId("color-swatch")).toBeNull();
    expect(screen.queryByLabelText("Answer")).toBeNull();
  });
});

describe("backend Random & Generator catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/random-generator-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 26 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug).sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_random");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      expect(c.definition.files, c.slug).toBeNull();
      expect(c.definition.output, c.slug).toBe("json");
      for (const f of c.definition.options) {
        expect(f.label.length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "select") expect((f.options ?? []).length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "number") expect(f.min !== undefined && f.max !== undefined, `${c.slug}.${f.name}`).toBe(true);
        if (f.type === "text" || f.type === "textarea") expect(f.placeholder || f.default !== undefined || f.example !== undefined, `${c.slug}.${f.name}`).toBeTruthy();
      }
      for (const locale of ["en", "kh"] as const) {
        const g = buildToolGuide({ tool: { name: c.name, slug: c.slug, strategy: "SERVER_PYTHON" }, definition: c.definition, locale });
        expect(g.steps.length, c.slug).toBe(4);
        for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(s, c.slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, c.slug).not.toContain("{{");
        }
      }
    }
  });

  const syncPath = resolve(__dirname, "../../../shadowtools-backend/src/main/java/com/shadowtools/features/catalog/service/CatalogSyncService.java");
  (existsSync(syncPath) ? it : it.skip)("keeps the category description under the 400-character database limit", () => {
    const sync = readFileSync(syncPath, "utf8");
    const m = sync.match(/new CategorySeed\("cat_random"[^\n]*\n\s*"([^"]+)"/);
    expect(m).toBeTruthy();
    expect(m![1].length).toBeLessThan(350);
  });
});
