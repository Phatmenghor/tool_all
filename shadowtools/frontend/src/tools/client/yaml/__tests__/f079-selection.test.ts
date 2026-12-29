import { expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

it("F079 yaml-path-tester distinguishes zero from a missing path", async () => {
  const source = "stock: [4, 0]";
  const query = (path: string) => run("yaml-tools", "yaml-path-tester", { source, input: source, path });
  expect((await query("$.stock[1]")).count).toBe(1);
  expect((await query("$.stock[2]")).count).toBe(0);
});
