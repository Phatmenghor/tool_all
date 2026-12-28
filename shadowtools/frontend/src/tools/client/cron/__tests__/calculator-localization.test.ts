import { expect, it } from "vitest";
import { calculatorTools } from "../tools/calculators";
import { runText } from "./c-helpers";

it.each([
  ["cron-execution-interval-calculator", "ចំនួនការដំណើរការដែលបានវាស់: 4", "Runs measured: 4"],
  ["cron-execution-frequency-calculator", "ក្នុងមួយម៉ោង:   5", "Per hour:   5"],
  ["cron-execution-count-calculator", "ការដំណើរការក្នុងចន្លោះនេះ: 5", "Runs in this window: 5"],
  ["cron-execution-window-calculator", "ចន្លោះពេល:", "Window:"],
  ["cron-executions-per-day-calculator", "ការដំណើរការក្នុងថ្ងៃខាងមុខ", "Runs in the next day"],
])("localizes the visible report from %s", async (slug, khLabel, enLabel) => {
  const input = "*/12 * * * *";
  const sample = { input, from: "2027-01-01 00:00", to: "2027-01-01 01:00", count: 4 };
  const kh = await runText(calculatorTools[slug], sample, { language: "kh" });
  expect(kh).toContain(`កន្សោម: ${input}`);
  expect(kh).toContain(khLabel);
  expect(kh).not.toContain(enLabel);
  const en = await runText(calculatorTools[slug], sample, { language: "en" });
  expect(en).toContain(`Expression: ${input}`);
  expect(en).toContain(enLabel);
});
