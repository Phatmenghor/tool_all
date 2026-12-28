// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

afterEach(() => {
  document.documentElement.removeAttribute("lang");
});

it.each([
  "cron-invalid-date-detector",
  "cron-impossible-schedule-detector",
])("localizes the expression heading for %s", async (slug) => {
  const options = { input: "0 0 30 2 *", from: "2026-01-15 12:00" };
  document.documentElement.lang = "km";
  const kh = await run("cron-tools", slug, options);
  expect(kh.split("\n")[0]).toBe("កន្សោម: 0 0 30 2 *");

  document.documentElement.lang = "en";
  const en = await run("cron-tools", slug, options);
  expect(en.split("\n")[0]).toBe("Expression: 0 0 30 2 *");
});
