// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

afterEach(() => {
  document.documentElement.removeAttribute("lang");
});

it.each([
  ["cron-ambiguous-local-time-detector", "30 1 * * *"],
  ["cron-daylight-saving-time-analyzer", "30 2 * * *"],
  ["cron-dst-transition-preview", "30 2 * * *"],
])("localizes the expression heading in %s", async (slug, expression) => {
  const options = { input: expression, timezone: "America/New_York", year: 2026 };
  document.documentElement.lang = "km";
  const kh = await run("cron-tools", slug, options);
  expect(kh.split("\n")[1]).toBe(`កន្សោម: ${expression}  (unix)`);

  document.documentElement.lang = "en";
  const en = await run("cron-tools", slug, options);
  expect(en.split("\n")[1]).toBe(`Expression: ${expression}  (unix)`);
});

it("localizes the average-interval heading while reporting a 1200-second interval", async () => {
  document.documentElement.lang = "km";
  const text = await run("cron-tools", "cron-average-execution-interval-calculator", {
    input: "*/20 * * * *",
    from: "2026-01-15 12:00",
  });
  expect(text).toContain("កន្សោម: */20 * * * *\n");
  expect(text).toContain("(1200 s)");
});

it.each([
  ["cron-bad-file-mode-analyzer", "cron[1]: (*system*x) INSECURE MODE (group/other writable) (/etc/cron.d/x)"],
  ["cron-command-not-found-analyzer", "/bin/sh: 1: node: not found"],
  ["cron-docker-execution-error-analyzer", "the input device is not a TTY"],
])("localizes the diagnostic table in %s", async (slug, evidence) => {
  const options = { input: `first line\n${evidence}` };
  document.documentElement.lang = "km";
  const kh = await run("cron-tools", slug, options);
  expect(kh).toContain("| # | មូលហេតុដែលអាចមាន | ចំនួនបន្ទាត់ | ភស្តុតាងដំបូង | អ្វីដែលត្រូវពិនិត្យ |");
  expect(kh).toContain(`បន្ទាត់ 2: \`${evidence}\``);

  document.documentElement.lang = "en";
  const en = await run("cron-tools", slug, options);
  expect(en).toContain("| # | possible cause | lines | first evidence | what to check |");
  expect(en).toContain(`line 2: \`${evidence}\``);
});
