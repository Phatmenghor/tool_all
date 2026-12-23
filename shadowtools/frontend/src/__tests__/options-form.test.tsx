import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  OptionsForm,
  defaultsFor,
  serializeOptions,
  validateOptions,
  validateOptionsMap,
  withDefaults,
} from "@/components/tools/options-form";
import { OptionField } from "@/features/categories";

const FIELDS: OptionField[] = [
  { name: "pages", label: "Pages", type: "pageRange", required: true },
  { name: "dpi", label: "Resolution", type: "number", default: 150, min: 72, max: 300 },
  { name: "password", label: "Password", type: "password", required: true, min: 6 },
  { name: "authorized", label: "I am authorised", type: "boolean", required: true },
  {
    name: "mode",
    label: "Mode",
    type: "select",
    default: "a",
    options: [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
    ],
  },
];

describe("option validation (mirrors server rules, never replaces them)", () => {
  it("applies category defaults: number fields start empty and fall back to their default when run", () => {
    expect(defaultsFor(FIELDS)).toEqual({ mode: "a" });
    expect(withDefaults(FIELDS, defaultsFor(FIELDS))).toMatchObject({ dpi: 150, mode: "a" });
    expect(withDefaults(FIELDS, { dpi: "" })).toMatchObject({ dpi: 150 });
    expect(withDefaults(FIELDS, { dpi: 300 })).toMatchObject({ dpi: 300 });
    expect(serializeOptions(FIELDS, { pages: "1" })).toMatchObject({ dpi: 150 });
  });

  it("reports the first problem in field order", () => {
    expect(validateOptions(FIELDS, {})).toBe("Pages is required");
    expect(validateOptions(FIELDS, { pages: "1-2" })).toBe("Password is required");
    expect(validateOptions(FIELDS, { pages: "1", password: "abc" })).toBe("Password must be at least 6 characters");
    expect(validateOptions(FIELDS, { pages: "1", password: "abcdef" })).toBe("Please confirm: I am authorised");
    expect(validateOptions(FIELDS, { pages: "1", password: "abcdef", authorized: true })).toBeNull();
  });

  it("checks number ranges", () => {
    const base = { pages: "1", password: "abcdef", authorized: true };
    expect(validateOptions(FIELDS, { ...base, dpi: 10 })).toBe("Resolution must be at least 72");
    expect(validateOptions(FIELDS, { ...base, dpi: 999 })).toBe("Resolution must be at most 300");
    expect(validateOptions(FIELDS, { ...base, dpi: "abc" })).toBe("Resolution must be a number");
  });

  it("serialises numbers as numbers and drops empty values", () => {
    expect(serializeOptions(FIELDS, { pages: "", dpi: "200", mode: "b", authorized: true })).toEqual({
      dpi: 200,
      mode: "b",
      authorized: true,
    });
  });

  it("collects per-field Zod errors, checks hex colors, and allows unlimited high values when max is omitted", () => {
    const schemaFields: OptionField[] = [
      { name: "cell_size", label: "Cell size", type: "number", min: 1, default: 400 },
      { name: "gap", label: "Gap", type: "number", min: 0, default: 10 },
      { name: "background", label: "Background", type: "color", default: "#ffffff" },
    ];
    expect(validateOptionsMap(schemaFields, { cell_size: 4000, gap: 500, background: "#1e3a8a" })).toEqual({});
    expect(validateOptionsMap(schemaFields, { cell_size: 0, gap: -1, background: "bad-hex" })).toEqual({
      cell_size: "Cell size must be at least 1",
      gap: "Gap must be at least 0",
      background: "Background must be a valid HEX colour (e.g. #ffffff)",
    });
  });
});

describe("OptionsForm", () => {
  it("renders labelled controls, reports edits, omits HTML min/max limits, and displays inline Zod errors", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<OptionsForm fields={FIELDS} values={{ dpi: 150, mode: "a" }} onChange={onChange} />);
    expect(screen.getByLabelText(/Pages/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/)).toHaveAttribute("type", "password");

    const dpiInput = screen.getByLabelText(/Resolution/);
    expect(dpiInput).not.toHaveAttribute("min");
    expect(dpiInput).not.toHaveAttribute("max");
    expect(screen.queryByTestId("opt-slider-dpi")).not.toBeInTheDocument();

    // Boolean options render a top title <label> above an h-10 Enabled/Disabled control matching inputs & selects
    expect(screen.getByText("I am authorised").closest("label")).toHaveAttribute("for", "opt-authorized");
    expect(screen.getByTestId("opt-field-authorized")).toHaveTextContent("Disabled");

    await userEvent.type(screen.getByLabelText(/Pages/), "1");
    expect(onChange).toHaveBeenLastCalledWith({ dpi: 150, mode: "a", pages: "1" });

    // Out-of-range value renders inline Zod error directly under the field
    rerender(<OptionsForm fields={FIELDS} values={{ dpi: 999, mode: "a" }} onChange={onChange} />);
    expect(screen.getByTestId("opt-error-dpi")).toHaveTextContent("Resolution must be at most 300");
  });

  it("keeps boolean fields in the 2-column grid and hides Background colour when Transparent background is true", () => {
    const collageFields: OptionField[] = [
      { name: "columns", label: "Columns", type: "number", min: 0, default: 0 },
      { name: "background", label: "Background colour", type: "color", default: "#ffffff" },
      { name: "transparent", label: "Transparent background", type: "boolean", default: false },
      { name: "format", label: "Save as", type: "select", default: "png", options: [{ value: "png", label: "PNG" }] },
    ];
    const { rerender } = render(
      <OptionsForm fields={collageFields} values={{ background: "#ffffff", transparent: false, format: "png" }} onChange={vi.fn()} />,
    );
    expect(screen.getByLabelText("Background colour")).toBeInTheDocument();
    const checkboxCell = screen.getByLabelText("Transparent background").closest("div.flex.flex-col");
    expect(checkboxCell?.className).not.toContain("md:col-span-2");

    rerender(
      <OptionsForm fields={collageFields} values={{ background: "#ffffff", transparent: true, format: "png" }} onChange={vi.fn()} />,
    );
    expect(screen.queryByLabelText("Background colour")).not.toBeInTheDocument();
  });
});
