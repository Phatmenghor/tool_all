import { expect, it } from "vitest";
import { planSplit } from "@/components/tools/pdf/split-planner";
import { balancedPartRanges } from "@/tools/pdf/organize-engines";

it("splits pages into parts whose sizes differ by at most one", () => {
  expect(balancedPartRanges(10, 4)).toEqual([
    [0, 2],
    [3, 5],
    [6, 7],
    [8, 9],
  ]);
  expect(balancedPartRanges(3, 9)).toEqual([
    [0, 0],
    [1, 1],
    [2, 2],
  ]);
  expect(balancedPartRanges(0, 2)).toEqual([]);
});

it("previews the same parts and drops ranges outside the document", () => {
  expect(planSplit({ mode: "parts", parts: 4 }, 10)).toEqual(["1-3", "4-6", "7-8", "9-10"]);
  expect(planSplit({ mode: "ranges", ranges: "1-2; 9" }, 3)).toEqual(["1-2"]);
});
