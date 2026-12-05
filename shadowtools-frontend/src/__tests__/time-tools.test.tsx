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
import { TIME_GROUPS, TIME_TOOL_SLUGS, timeExtraKey, timeGroupOf } from "@/lib/time-tools";
import { toolVisual } from "@/lib/tool-visual";
import { axiosClient } from "@/utils/axios";

vi.mock("@/utils/axios", () => ({ axiosClient: { get: vi.fn() } }));

const SLUGS = Object.values(TIME_GROUPS).flat();
const KHMER = /[ក-៿]/;

const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null,
  options: [{ name: "dateTime", label: "Date and time", type: "text", default: "2026-12-04 09:00" }],
  output: "json",
  ...over,
});

describe("Date & Time Tools classification", () => {
  it("has exactly 30 unique slugs across three groups", () => {
    expect(SLUGS).toHaveLength(30);
    expect(new Set(SLUGS).size).toBe(30);
    expect(TIME_TOOL_SLUGS.size).toBe(30);
    expect(Object.fromEntries(Object.entries(TIME_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ zones: 9, schedules: 11, calendars: 10 });
  });

  it("never overlaps PDF, Image, Developer, Text, File, Office, Data, QR or Calculator tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
      expect(fileGroupOf(slug), slug).toBeNull();
      expect(officeGroupOf(slug), slug).toBeNull();
      expect(dataGroupOf(slug), slug).toBeNull();
      expect(qrGroupOf(slug), slug).toBeNull();
      expect(calcGroupOf(slug), slug).toBeNull();
    }
    expect(timeGroupOf("merge-pdf")).toBeNull();
    expect(timeGroupOf("age-calculator")).toBeNull();
    expect(timeGroupOf("unix-timestamp-converter")).toBeNull();
    expect(timeGroupOf("working-days-calculator")).toBe("schedules");
    expect(timeGroupOf("moon-phase-calculator")).toBe("calendars");
    expect(timeGroupOf("epoch-batch-converter")).toBe("zones");
    expect(timeGroupOf("sleep-cycle-bedtime-calculator")).toBe("schedules");
    expect(timeGroupOf("solstice-equinox-finder")).toBe("calendars");
    expect(timeExtraKey("time-zone-difference-calculator")).toBe("timeZoneDifferenceCalculator");
    expect(timeExtraKey("working-days-calculator")).toBe("workingDaysCalculator");
    expect(timeExtraKey("utc-iso8601-converter")).toBe("utcIso8601Converter");
  });
});

describe("Date & Time Tools icons", () => {
  it("gives every tool an icon and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(26);
    expect(toolVisual("timezone-converter").gradient).not.toBe(toolVisual("moon-phase-calculator").gradient);
  });

  it("keeps other suites' visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("loan-emi-calculator").Icon).toBeTruthy();
    expect(toolVisual("unix-timestamp-converter").Icon).toBeTruthy();
  });

  it("shows the Date & Time category with the Clock icon", () => {
    const { container } = render(<CategoryIcon name="Clock" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-clock");
  });
});

describe("Date & Time Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 30 tools (${locale})`, () => {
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

  it("tells people to fill in the boxes and read the answer here", () => {
    const g = buildToolGuide({ tool: { name: "Timezone Converter", slug: "timezone-converter", strategy: "SERVER_PYTHON" }, definition: def(), locale: "en" });
    expect(g.steps[0]).toMatch(/Fill in/i);
    expect(g.steps[0]).not.toMatch(/Add your/i);
    expect(g.steps[3]).toMatch(/read them here/i);
  });
});

describe("Date & Time Tools result panel", () => {
  const job = (over: Partial<JobResponse>): JobResponse => ({ id: "j", tool: "timezone-converter", status: "SUCCEEDED", filename: "r.json", downloadUrl: "/d/1", ...over }) as JobResponse;

  it("shows the answer as a headline, readable names, Yes/No and a timezone table", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: {
        answer: "2026-12-04 09:00 in Asia/Phnom_Penh is 2026-12-03 21:00 in America/New_York", utc: "2026-12-04 02:00", fromOffset: "UTC+07:00", happensTwice: false,
        usWeek: 49, isoWeek: 49, time24: "18:30",
        conversions: [{ zone: "America/New_York", localTime: "2026-12-03 21:00", dayShift: "previous day" }, { zone: "Asia/Tokyo", localTime: "2026-12-04 11:00", dayShift: "same day" }],
      },
    });
    render(<ResultPanel result={job({})} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("America/New_York");
    expect(screen.getByText("Happens twice")).toBeTruthy();
    expect(screen.getByText("No")).toBeTruthy();
    expect(screen.getByText("From offset")).toBeTruthy();
    expect(screen.getByText("US week")).toBeTruthy();
    expect(screen.getByText("ISO week")).toBeTruthy();
    expect(screen.getByText("Time 24")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Local time" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Day shift" })).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("shows a calendar grid with day names as columns", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: { answer: "December 2026", calendar: [{ week: "2026-W49", Mon: "", Tue: 1, Wed: 2 }, { week: "2026-W50", Mon: 7, Tue: 8, Wed: 9 }] },
    });
    render(<ResultPanel result={job({ tool: "monthly-calendar-generator" })} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("December 2026");
    expect(screen.getByRole("columnheader", { name: "Mon" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Week" })).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("shows the new schedule, sorter and season tables with readable headers", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      data: {
        answer: "4 work blocks from 09:00 to 12:50", workMinutes: 150, breakMinutes: 20, totalHours: 2.83, percentElapsed: 50.01, duplicatesRemoved: 1, toIsAhead: true, marchEquinoxUtc: "2026-03-20 14:45",
        schedule: [{ no: 1, type: "Work 1", start: "09:00", end: "09:50", minutes: 50 }, { no: 2, type: "Break", start: "09:50", end: "10:00", minutes: 10 }],
        events: [{ event: "March equinox", utc: "2026-03-20 14:45", northernHemisphere: "Spring starts" }],
      },
    });
    render(<ResultPanel result={job({ tool: "work-schedule-block-builder" })} isJson isText={false} />);
    expect(await screen.findByLabelText("Answer")).toHaveTextContent("4 work blocks");
    expect(screen.getByText("Work minutes")).toBeTruthy();
    expect(screen.getByText("To is ahead")).toBeTruthy();
    expect(screen.getByText("March equinox UTC")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Northern hemisphere" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Minutes" })).toBeTruthy();
    expect(screen.getAllByRole("row").length).toBeGreaterThanOrEqual(5);
  });

  it("leaves other suites' JSON reports exactly as they were", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({ data: { answer: "x", valid: true, rows: [{ colName: 1 }] } });
    render(<ResultPanel result={job({ tool: "validate-csv-structure" })} isJson isText={false} />);
    expect(await screen.findByText("true")).toBeTruthy();
    expect(screen.queryByLabelText("Answer")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "colName" })).toBeTruthy();
  });
});

describe("backend Date & Time catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/date-time-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 30 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug).sort()).toEqual([...SLUGS].sort());
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_time");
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
        if (f.type === "text") expect(f.placeholder || f.default !== undefined || f.example !== undefined, `${c.slug}.${f.name}`).toBeTruthy();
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
});
