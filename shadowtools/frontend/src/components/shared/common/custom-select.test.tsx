import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CustomSelect } from "./custom-select";

describe("CustomSelect", () => {
  it("names the trigger after its visible label", () => {
    render(<CustomSelect label="Status" options={[{ value: "a", label: "A" }]} value="a" onValueChange={() => {}} />);
    expect(screen.getByRole("combobox", { name: "Status" })).toBeTruthy();
  });
});
