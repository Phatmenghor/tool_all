import { expect, it } from "vitest";
import { destructiveWarning } from "../core/b-kit";

it("keeps destructive warnings commented and explains recovery in Khmer", () => {
  const root = document.documentElement;
  const original = root.lang;
  try {
    root.lang = "km";
    const lines = destructiveWarning("removes files", "--").split("\n");
    expect(lines.every((line) => line.startsWith("-- "))).toBe(true);
    expect(lines[1]).toContain("សាកល្បង");
    expect(lines[3]).toContain("ច្បាប់បម្រុង");
    root.lang = "en";
    expect(destructiveWarning("removes files")).toContain("# 1. Run the dry-run");
  } finally {
    root.lang = original;
  }
});
