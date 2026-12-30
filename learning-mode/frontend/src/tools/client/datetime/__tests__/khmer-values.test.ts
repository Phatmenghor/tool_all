// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { DATETIME_ENGINES } from "../index";

const run = (slug: string, options: Record<string, unknown>) =>
  (DATETIME_ENGINES[slug] as (a: unknown) => Record<string, any>)({ options, files: [] });
const setLang = (l: string) => (document.documentElement.lang = l);
const SAMPLES: [string, Record<string, unknown>][] = [
  ["timezone-converter", { fromZone: "America/New_York", toZones: "UTC, Asia/Phnom_Penh", dateTime: "2026-03-08 12:00" }],
  ["world-clock-meeting-planner", { zones: "UTC, Asia/Phnom_Penh", date: "2026-03-09" }],
  ["add-subtract-time-calculator", { start: "2026-01-31", days: 3, months: 1, hours: 2 }],
  ["working-days-calculator", { startDate: "2026-01-01", endDate: "2026-01-31", holidays: "2026-01-01" }],
  ["countdown-target-calculator", { target: "2026-12-31", now: "2026-01-01" }],
];

describe("Khmer wording of date and time report values", () => {
  afterEach(() => setLang("en"));

  it("keeps the English wording byte for byte", () => {
    setLang("en");
    expect(run("timezone-converter", SAMPLES[0][1]).answer).toBe("2026-03-08 12:00 in America/New_York is 2026-03-08 16:00 in UTC");
    expect(run("timezone-converter", SAMPLES[0][1]).conversions[0].dayShift).toBe("same day");
    expect(run("world-clock-meeting-planner", SAMPLES[1][1]).answer).toBe("1 meeting start time(s) work for everyone");
    const add = run("add-subtract-time-calculator", SAMPLES[2][1]);
    expect(add).toMatchObject({ operation: "add", amount: "1 months, 3 days, 2 hours", weekday: "Tuesday" });
    expect(run("working-days-calculator", SAMPLES[3][1]).answer).toBe("21 working days");
    expect(run("working-days-calculator", { startDate: "2026-01-01", addWorkingDays: 5 }).answer).toBe("2026-01-08 (Thursday)");
    expect(run("countdown-target-calculator", SAMPLES[4][1])).toMatchObject({
      answer: "364 days, 0 hours, 0 minutes to go",
      targetWeekday: "Thursday",
    });
  });

  it("writes Khmer words in every answer, unit, weekday and day shift", () => {
    setLang("km");
    expect(run("timezone-converter", SAMPLES[0][1]).answer).toBe("2026-03-08 12:00 ក្នុង America/New_York ត្រូវនឹង 2026-03-08 16:00 ក្នុង UTC");
    expect(
      run("timezone-converter", { fromZone: "UTC", toZones: "Asia/Phnom_Penh", dateTime: "2026-03-08 20:00" }).conversions[0].dayShift,
    ).toBe("ថ្ងៃបន្ទាប់");
    expect(
      run("world-clock-meeting-planner", { zones: "UTC, America/Los_Angeles", date: "2026-03-09", workStart: "09:00", workEnd: "09:30" })
        .tip,
    ).toMatch(/សាកល្បង/);
    expect(run("add-subtract-time-calculator", SAMPLES[2][1])).toMatchObject({
      operation: "បូក",
      amount: "1 ខែ, 3 ថ្ងៃ, 2 ម៉ោង",
      weekday: "ថ្ងៃអង្គារ",
    });
    expect(run("working-days-calculator", SAMPLES[3][1]).answer).toBe("21 ថ្ងៃធ្វើការ");
    expect(run("working-days-calculator", { startDate: "2026-01-01", addWorkingDays: 5 }).answer).toBe("2026-01-08 (ថ្ងៃព្រហស្បតិ៍)");
    expect(run("countdown-target-calculator", SAMPLES[4][1])).toMatchObject({
      answer: "364 ថ្ងៃ 0 ម៉ោង 0 នាទី ទៀត",
      targetWeekday: "ថ្ងៃព្រហស្បតិ៍",
    });
  });

  it("shows no English sentence in any Khmer sample", () => {
    setLang("km");
    for (const [slug, o] of SAMPLES) {
      const out = JSON.stringify(run(slug, o));
      expect(out, slug).not.toMatch(/working days|to go|same day|meeting start|\b(Monday|Tuesday|Thursday)\b|\d (days|hours|months)/);
    }
  });
});
