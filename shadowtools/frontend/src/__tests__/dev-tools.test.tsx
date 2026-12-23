import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { OptionsForm, defaultsFor } from "@/components/tools/options-form";
import type { OptionField, ToolDefinitionJson } from "@/features/catalogs";
import { DEV_GROUPS, DEV_TOOL_SLUGS, devExtraKey, devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { toolVisual } from "@/lib/tool-visual";

const SLUGS = Object.values(DEV_GROUPS).flat();
const KHMER = /[ក-៿]/;
const textDef = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: null as never,
  options: [{ name: "input", label: "JSON", type: "textarea", required: true, placeholder: "Paste your JSON here", example: '{"a":1}' }, { name: "indent", label: "Indentation", type: "select", default: "2", options: [{ value: "2", label: "2 spaces" }] }],
  output: "text",
  ...over,
});

describe("Developer Tools classification", () => {
  it("has exactly 68 unique slugs across six groups", () => {
    expect(SLUGS).toHaveLength(68);
    expect(new Set(SLUGS).size).toBe(68);
    expect(DEV_TOOL_SLUGS.size).toBe(68);
    expect(Object.fromEntries(Object.entries(DEV_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ data: 16, encoding: 12, security: 10, text: 12, web: 10, net: 8 });
  });

  it("never overlaps PDF or Image tools", () => {
    for (const slug of SLUGS) expect(imageGroupOf(slug), slug).toBeNull();
    expect(devGroupOf("merge-pdf")).toBeNull();
    expect(devGroupOf("jpg-to-png")).toBeNull();
    expect(devGroupOf("jwt-decoder")).toBe("encoding");
    expect(devExtraKey("jwt-decoder")).toBe("jwtDecoder");
  });
});

describe("Developer Tools icons", () => {
  it("gives every developer tool its own icon and a gradient from its group family", () => {
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
    }
    expect(toolVisual("json-formatter").gradient).not.toBe(toolVisual("hash-generator").gradient);
  });

  it("keeps PDF and image visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
    expect(toolVisual("compress-image").Icon).toBeTruthy();
  });
});

describe("Developer Tools options form", () => {
  const fields: OptionField[] = [
    { name: "input", label: "JSON", type: "textarea", required: true, placeholder: "Paste your JSON here", example: '{"a":1}', rows: 10 },
    { name: "secret", label: "Secret", type: "password", example: "demo-secret" },
    { name: "indent", label: "Indentation", type: "select", default: "2", options: [{ value: "2", label: "2 spaces" }, { value: "4", label: "4 spaces" }] },
  ];

  function Harness() {
    const [v, setV] = useState(defaultsFor(fields));
    return <OptionsForm fields={fields} values={v} onChange={setV} />;
  }

  it("shows the field's own placeholder and fills the example on request", () => {
    render(<Harness />);
    const box = screen.getByLabelText(/JSON/) as HTMLTextAreaElement;
    expect(box).toHaveAttribute("placeholder", "Paste your JSON here");
    expect(box).toHaveAttribute("rows", "10");
    expect(box).toHaveAttribute("spellcheck", "false");
    fireEvent.click(screen.getAllByRole("button", { name: /try an example/i })[0]);
    expect(box.value).toBe('{"a":1}');
  });

  it("keeps passwords masked and never auto-completes them", () => {
    render(<Harness />);
    const pw = screen.getByLabelText("Secret");
    expect(pw).toHaveAttribute("type", "password");
    expect(pw).toHaveAttribute("autocomplete", "off");
  });
});
