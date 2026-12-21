import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("merges conflicting tailwind classes and drops falsy values", () => {
    expect(cn("p-2", false && "x", "p-4")).toBe("p-4");
    expect(cn("a", ["b", { c: true, d: false }])).toBe("a b c");
  });
});
