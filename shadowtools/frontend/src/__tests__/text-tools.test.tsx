import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { OptionsForm, defaultsFor } from "@/components/tools/options-form";
import { CatalogIcon } from "@/components/site/catalog-icon";
import type { OptionField, ToolDefinitionJson } from "@/features/catalogs";
import { DEV_TOOL_SLUGS, devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { TEXT_GROUPS, TEXT_TOOL_SLUGS, textExtraKey, textGroupOf } from "@/lib/text-tools";
import { toolVisual } from "@/lib/tool-visual";

const SLUGS = Object.values(TEXT_GROUPS).flat();
const KHMER = /[ក-៿]/;
const textDef = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null as never,
  options: [
    { name: "input", label: "Text", type: "textarea", required: true, placeholder: "Paste text with extra spaces here", example: "a    b", rows: 8 },
    { name: "trimLines", label: "Trim spaces at the start and end of every line", type: "boolean", default: true },
  ],
  output: "text",
  ...over,
});

describe("Text Tools classification", () => {
  it("has exactly 30 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(30);
    expect(new Set(SLUGS).size).toBe(30);
    expect(TEXT_TOOL_SLUGS.size).toBe(30);
    expect(Object.fromEntries(Object.entries(TEXT_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ clean: 8, lines: 8, extract: 7, transform: 7 });
  });

  it("never overlaps PDF, Image or Developer tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(DEV_TOOL_SLUGS.has(slug), slug).toBe(false);
    }
    expect(textGroupOf("merge-pdf")).toBeNull();
    expect(textGroupOf("jpg-to-png")).toBeNull();
    expect(textGroupOf("json-formatter")).toBeNull();
    expect(textGroupOf("word-frequency-counter")).toBe("extract");
    expect(textExtraKey("word-frequency-counter")).toBe("wordFrequencyCounter");
    expect(textExtraKey("rot13-caesar-cipher")).toBe("rot13CaesarCipher");
  });
});

describe("Text Tools icons", () => {
  it("gives every text tool its own icon and a gradient from its group family", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(25);
    expect(toolVisual("remove-extra-spaces").gradient).not.toBe(toolVisual("extract-emails").gradient);
  });

  it("keeps PDF, Image and Developer visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
    expect(toolVisual("compress-image").Icon).toBeTruthy();
    expect(toolVisual("json-formatter").Icon).toBeTruthy();
    expect(toolVisual("json-formatter").gradient).not.toBe(toolVisual("reverse-text").gradient);
  });

  it("shows the Text Tools catalog with its own icon", () => {
    const { container } = render(<CatalogIcon name="Type" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-type");
  });
});

describe("Text Tools options form", () => {
  const fields: OptionField[] = [
    { name: "input", label: "Text", type: "textarea", required: true, placeholder: "Paste text with extra spaces here", example: "a    b", rows: 8 },
    { name: "mode", label: "Mode", type: "select", default: "all", options: [{ value: "all", label: "All" }, { value: "collapse", label: "Collapse" }] },
  ];

  function Harness() {
    const [v, setV] = useState(defaultsFor(fields));
    return <OptionsForm fields={fields} values={v} onChange={setV} />;
  }

  it("shows the field's own placeholder and fills the example on request", () => {
    render(<Harness />);
    const box = screen.getByLabelText(/Text/) as HTMLTextAreaElement;
    expect(box).toHaveAttribute("placeholder", "Paste text with extra spaces here");
    expect(box).toHaveAttribute("rows", "8");
    fireEvent.click(screen.getAllByRole("button", { name: /try an example/i })[0]);
    expect(box.value).toBe("a    b");
  });
});
