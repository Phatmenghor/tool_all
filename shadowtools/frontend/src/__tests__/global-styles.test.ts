// No other test loads CSS, so a truncated file would leave every page unstyled.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function blockFor(css: string, opener: string): string {
  const start = css.indexOf(opener);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = css.indexOf("}", start);
  expect(end).toBeGreaterThan(start);
  return css.slice(start, end + 1);
}

describe("globals.css", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles/globals.css"), "utf8");

  it("includes Tailwind base, components, and utilities directives", () => {
    expect(css).toContain("@tailwind base;");
    expect(css).toContain("@tailwind components;");
    expect(css).toContain("@tailwind utilities;");
  });

  it("defines --background in both :root and .dark theme blocks", () => {
    expect(blockFor(css, ":root {")).toContain("--background:");
    expect(blockFor(css, ".dark {")).toContain("--background:");
  });
});
