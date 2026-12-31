// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { timezoneConverter } from "../zones";
import { dateLines, parseDate, parseTime, uiLabel } from "../common";

describe("field names inside date and time errors", () => {
  afterEach(() => {
    document.documentElement.lang = "en";
  });

  it("keeps the English wording on an English page", () => {
    document.documentElement.lang = "en";
    expect(uiLabel("the meeting date")).toBe("the meeting date");
    expect(() => parseDate("zz", "the meeting date")).toThrow(/the meeting date/);
  });

  it("uses the Khmer field label on a Khmer page", () => {
    document.documentElement.lang = "km";
    expect(uiLabel("the meeting date")).toBe("កាលបរិច្ឆេទប្រជុំ");
    expect(() => parseDate("zz", "the meeting date")).toThrow(/កាលបរិច្ឆេទប្រជុំ/);
    expect(() => parseDate("zz", "the meeting date")).not.toThrow(/meeting date/);
    expect(() => parseTime("zz", "the work start")).not.toThrow(/work start/i);
  });

  it("names the line of a wrong holiday once, in both languages", () => {
    document.documentElement.lang = "en";
    expect(() => dateLines("zz")).toThrow(/^Line 1: Please enter holiday as YYYY-MM-DD/);
    document.documentElement.lang = "km";
    expect(() => dateLines("zz")).not.toThrow(/holiday|Count from/);
    expect(uiLabel("the current date and time")).not.toMatch(/current/);
  });
});

it("identifies the second 01:30 in New York as 06:30 UTC after the November clock change", () => {
  const options = { dateTime: "2026-11-01 01:30", fromZone: "America/New_York", toZones: "UTC" };
  document.documentElement.lang = "en";
  expect(timezoneConverter(options)).toMatchObject({ utc: "2026-11-01 05:30", fromOffset: "UTC-04:00" });
  const later = timezoneConverter({ ...options, ambiguous: "later" });
  expect(later).toMatchObject({ utc: "2026-11-01 06:30", fromOffset: "UTC-05:00" });
  expect(later.note).toContain("second occurrence");
  try {
    document.documentElement.lang = "km";
    expect(timezoneConverter({ ...options, ambiguous: "later" }).note).toContain("លើកទីពីរ");
  } finally {
    document.documentElement.lang = "en";
  }
});
