import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultPanel } from "@/components/tools/result-panel";
import { CategoryIcon } from "@/components/site/category-icon";
import type { JobResponse, ToolDefinitionJson } from "@/types/catalog";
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

