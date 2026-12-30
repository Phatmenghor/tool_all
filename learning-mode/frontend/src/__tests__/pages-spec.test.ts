import { describe, expect, it } from "vitest";
import { pagesToSpec } from "@/components/tools/pdf/pages-spec";

describe("pagesToSpec", () => {
  it("writes page lists as ranges", () => {
    expect(pagesToSpec([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7, 8");
  });

  it("sorts, de-duplicates and keeps two-page runs as a list", () => {
    expect(pagesToSpec([5, 3, 3, 1, 2])).toBe("1-3, 5");
    expect(pagesToSpec([4, 5])).toBe("4, 5");
    expect(pagesToSpec([])).toBe("");
  });
});
