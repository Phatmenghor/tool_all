import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { OptionField } from "@/features/categories";
import { OptionsForm } from "@/components/tools/options-form";

const fields = [
  { name: "action", label: "Action", type: "select", options: [{ value: "a", label: "A" }] },
  { name: "token", label: "Token", type: "textarea" },
  { name: "claims", label: "Claims", type: "textarea" },
] as OptionField[];

describe("OptionsForm layout", () => {
  it("gives a select before two text boxes its own row and keeps the boxes together", () => {
    render(<OptionsForm fields={fields} values={{}} onChange={() => {}} />);
    const wide = (name: string) => screen.getByTestId(`opt-field-${name}`).className.includes("col-span-2");
    expect([wide("action"), wide("token"), wide("claims")]).toEqual([true, false, false]);
  });
});
