import { afterEach, expect, it } from "vitest";
import { clearScreensForTests, getToolScreen, registerCategoryScreen } from "../registry";

afterEach(clearScreensForTests);

it("finds a tool's family screen under the reorganised category slugs", () => {
  registerCategoryScreen("calculator-tools", { basicOptions: ["a"] });
  registerCategoryScreen("unit-conversion-tools", { basicOptions: ["b"] });
  expect(getToolScreen("age-calculator", "calculators-converters")?.basicOptions).toEqual(["a"]);
  expect(getToolScreen("area-converter", "calculators-converters")?.basicOptions).toEqual(["b"]);
  expect(getToolScreen("not-a-tool", "calculators-converters")).toBeUndefined();
});
