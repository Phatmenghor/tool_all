import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OptionsForm, defaultsFor, serializeOptions, validateOptions, withDefaults } from "@/components/tools/options-form";
import { OptionField } from "@/types/catalog";

const FIELDS: OptionField[] = [
  { name: "pages", label: "Pages", type: "pageRange", required: true },
  { name: "dpi", label: "Resolution", type: "number", default: 150, min: 72, max: 300 },
  { name: "password", label: "Password", type: "password", required: true, min: 6 },
  { name: "authorized", label: "I am authorised", type: "boolean", required: true },
  { name: "mode", label: "Mode", type: "select", default: "a", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] },
];

describe("option validation (mirrors server rules, never replaces them)", () => {
  it("applies catalog defaults: number fields start empty and fall back to their default when run", () => {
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
    expect(serializeOptions(FIELDS, { pages: "", dpi: "200", mode: "b", authorized: true })).toEqual({ dpi: 200, mode: "b", authorized: true });
  });
});

describe("OptionsForm", () => {
  it("renders labelled controls and reports edits", async () => {
    const onChange = vi.fn();
    render(<OptionsForm fields={FIELDS} values={{ dpi: 150, mode: "a" }} onChange={onChange} />);
    expect(screen.getByLabelText(/Pages/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/)).toHaveAttribute("type", "password");
    await userEvent.type(screen.getByLabelText(/Pages/), "1");
    expect(onChange).toHaveBeenLastCalledWith({ dpi: 150, mode: "a", pages: "1" });
  });
});
