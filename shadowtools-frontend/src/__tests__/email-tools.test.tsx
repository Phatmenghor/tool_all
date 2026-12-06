import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { CategoryIcon } from "@/components/site/category-icon";
import type { ToolDefinitionJson } from "@/types/catalog";
import { devGroupOf } from "@/lib/dev-tools";
import { fileGroupOf } from "@/lib/file-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { officeGroupOf } from "@/lib/office-tools";
import { dataGroupOf } from "@/lib/data-tools";
import { qrGroupOf } from "@/lib/qr-tools";
import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { colorGroupOf } from "@/lib/color-tools";
import { fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import { EMAIL_GROUPS, EMAIL_TOOL_SLUGS, emailExtraKey, emailGroupOf } from "@/lib/email-tools";
import { toolVisual } from "@/lib/tool-visual";

const SLUGS = Object.values(EMAIL_GROUPS).flat();
const KHMER = /[ក-៿]/;
const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({ files: null, options: [{ name: "n", label: "Number", type: "number", default: 5, min: 1, max: 100 }], output: "json", ...over });

describe("Email & Communication Tools classification", () => {
  it("has exactly 18 unique slugs in the right groups", () => {
    expect(SLUGS).toHaveLength(18);
    expect(new Set(SLUGS).size).toBe(18);
    expect(EMAIL_TOOL_SLUGS.size).toBe(18);
    expect(Object.fromEntries(Object.entries(EMAIL_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({"dns": 3, "compose": 8, "analyze": 7});
  });

  it("never overlaps another suite", () => {
    for (const slug of SLUGS) {
      for (const f of [imageGroupOf, devGroupOf, textGroupOf, fileGroupOf, officeGroupOf, dataGroupOf, qrGroupOf, calcGroupOf, timeGroupOf, unitGroupOf, randomGroupOf, colorGroupOf, fontGroupOf]) expect(f(slug), slug).toBeNull();
      expect(extraToolOf(slug)?.ns, slug).toBe("email");
      expect(emailGroupOf(slug), slug).toBeTruthy();
    }
    expect(emailGroupOf("merge-pdf")).toBeNull();
    expect(emailExtraKey("eml-raw-email-header-inspector")).toBe("emlRawEmailHeaderInspector");
  });
});

describe("Email & Communication Tools icons", () => {
  it("gives every tool an icon and a gradient", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(9);
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
  });

  it("shows the category icon", () => {
    const { container } = render(<CategoryIcon name="Mail" />);
    expect(container.querySelector("svg")?.getAttribute("class")).not.toContain("lucide-wrench");
  });
});

