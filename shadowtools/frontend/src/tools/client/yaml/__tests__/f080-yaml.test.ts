import { expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

const source = 'rate: -0.25\ncode: "004"\nenabled: true\n';
it("yaml-to-typescript", async () => {
  const output = await run("yaml-tools", "yaml-to-typescript", { source });
  expect(output).toMatch(/rate: number;\s+code: string;\s+enabled: boolean;/);
});

it("yaml-to-php", async () => {
  const output = await run("yaml-tools", "yaml-to-php", { source });
  expect(output).toMatch(/public float \$rate;\s+public string \$code;\s+public bool \$enabled;/);
});

it("yaml-unsafe-tag-detector", async () => {
  const source = 'a: "!ignored"\nb: !!int 2\nc: !local item\n';
  expect(await run("yaml-tools", "yaml-unsafe-tag-detector", { source })).toEqual({
    documents: [[{ tag: "!local", ecosystem: "custom", offset: source.indexOf("item") }]],
  });
});
