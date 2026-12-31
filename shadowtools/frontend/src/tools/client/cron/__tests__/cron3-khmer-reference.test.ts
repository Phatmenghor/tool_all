// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

afterEach(() => document.documentElement.removeAttribute("lang"));
const kh = () => void (document.documentElement.lang = "km");
const en = () => void (document.documentElement.lang = "en");

it("cron-field-reference table rows are Khmer in km and English otherwise", async () => {
  kh();
  const k = await run("cron-tools", "cron-field-reference", {});
  expect(k).toContain("| នាទី | 0-59 | - |");
  expect(k).toContain("| ថ្ងៃនៃសប្តាហ៍ | 0-7 | SUN-SAT |");
  expect(k).not.toContain("| day of month |");
  en();
  const e = await run("cron-tools", "cron-field-reference", {});
  expect(e).toContain("| day of month | 1-31 | - |");
  expect(e).not.toMatch(/នាទី \| 0-59/);
});

it("special characters matrix uses Khmer yes/no in km", async () => {
  kh();
  const k = await run("cron-tools", "cron-special-characters-reference", {});
  expect(k).toContain("| ? | ទេ | បាទ/ចាស | បាទ/ចាស | បាទ/ចាស | ទេ |");
  expect(k).toContain("| តួអក្សរ |");
  en();
  expect(await run("cron-tools", "cron-special-characters-reference", {})).toContain("| ? | no | yes | yes | yes | no |");
});

it("syntax and macro references keep expressions and translate the words", async () => {
  kh();
  const m = await run("cron-tools", "cron-macro-reference", {});
  expect(m).toContain("| @reboot | ពេល daemon ចាប់ផ្តើម |");
  expect(m).toContain("| @daily / @midnight | 0 0 * * * |");
  const s = await run("cron-tools", "cron-expression-syntax-reference", {});
  expect(s).toContain("| ប្រព័ន្ធ |");
  en();
  expect(await run("cron-tools", "cron-expression-syntax-reference", {})).toContain("| System | Fields | Order | Notes |");
});

it("excessive frequency detector and runtime overlap calculator are Khmer", async () => {
  kh();
  const a = await run("cron-tools", "cron-excessive-frequency-detector", { input: "* * * * *" });
  expect(a).toContain("ដំណើរការ/ថ្ងៃ");
  expect(a).not.toMatch(/runs\/day|EXCESSIVE|\d min\./);
  const b = await run("cron-tools", "cron-job-runtime-overlap-calculator", { input: "*/5 * * * *", runtime: "7m" });
  expect(b).toContain("រយៈពេលដំណើរការ");
  expect(b).not.toContain("Run time");
  en();
  expect(await run("cron-tools", "cron-excessive-frequency-detector", { input: "* * * * *" })).toContain("runs/day");
});

it("dialect labels show Khmer field counts in km", async () => {
  kh();
  const r = await run("cron-tools", "cron-list-value-inspector", { input: "0,15 8 1,15 * *" });
  expect(r).toContain("(5 វាល)");
  expect(r).not.toContain("5 fields");
  en();
  expect(await run("cron-tools", "cron-list-value-inspector", { input: "0,15 8 1,15 * *" })).toContain("(5 fields)");
});

it("schedule conflict and overlap detectors stay different tools", async () => {
  en();
  const input = "0 2 * * *\n3 2 * * *";
  const o = await run("cron-tools", "cron-overlapping-schedule-detector", { input });
  const c = await run("cron-tools", "cron-schedule-conflict-detector", { input });
  expect(o).not.toBe(c);
  expect(c).toMatch(/\+3 min/);
});

it("log duration cells use Khmer units", async () => {
  kh();
  const r = await run("cron-tools", "cron-execution-duration-analyzer", {
    input: "Jan 15 03:00:01 h CRON[1]: (u) CMD (a)\nJan 15 03:00:01 h CRON[1]: (u) CMD (a)",
  });
  expect(r).not.toMatch(/\d ms\b/);
});
