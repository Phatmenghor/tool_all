import { describe, expect, it } from "vitest";
import { dateTimeFormat, formatDate, formatDayMonth } from "@/utils/date/date-time-format";

describe("date formatting (Asia/Phnom_Penh)", () => {
  it("returns placeholders for empty or invalid input", () => {
    expect(dateTimeFormat(null)).toBe("- - -");
    expect(dateTimeFormat("garbage")).toBe("- - -");
    expect(formatDate(undefined)).toBe("- - -");
    expect(formatDayMonth("garbage")).toBe("—");
  });

  it("shifts UTC timestamps to UTC+7", () => {
    expect(dateTimeFormat("2026-01-02T17:30:00Z")).toBe("03/01/2026, 12:30 AM");
  });

  it("formats plain dates without drifting a day", () => {
    expect(formatDate("2026-03-05")).toBe("05-03-2026");
  });

  it("formats day and month", () => {
    expect(formatDayMonth("2026-12-01T05:00:00Z")).toBe("Dec 1");
  });
});
