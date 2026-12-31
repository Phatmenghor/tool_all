import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { OptionsForm, type OptionValues } from "@/components/tools/options-form";
import type { OptionField } from "@/features/categories";

const fields: OptionField[] = [
  { name: "length", label: "Length", type: "number", default: 16 },
  { name: "lower", label: "Lowercase", type: "boolean", default: true },
  { name: "upper", label: "Uppercase", type: "boolean", default: true },
  { name: "digits", label: "Numbers", type: "boolean", default: false },
  { name: "symbols", label: "Symbols", type: "boolean", default: false },
  { name: "agree", label: "I agree", type: "boolean", required: true },
];

function Harness({ start }: { start: OptionValues }) {
  const [v, setV] = useState<OptionValues>(start);
  return (
    <>
      <OptionsForm fields={fields} values={v} onChange={setV} />
      <output data-testid="out">{JSON.stringify(v)}</output>
    </>
  );
}
const out = () => JSON.parse(screen.getByTestId("out").textContent!);
const openMulti = () => fireEvent.click(document.getElementById("opt-multi")!);

describe("on/off options in one multi-select", () => {
  it("shows a single multi-select that names the choice", () => {
    render(<Harness start={{ lower: true, upper: true, digits: false, symbols: false }} />);
    expect(screen.getAllByTestId("opt-multi")).toHaveLength(1);
    expect(document.getElementById("opt-multi")!.textContent).toBe("Lowercase, Uppercase");
  });

  it("sums up three or more choices and never shows an x/y count", () => {
    render(<Harness start={{ lower: true, upper: true, digits: true, symbols: false }} />);
    expect(document.getElementById("opt-multi")!.textContent).toBe("3 selected");
    expect(document.body.textContent).not.toMatch(/\d+\/\d+/);
  });

  it("ticks several options independently", () => {
    render(<Harness start={{ lower: true, upper: true, digits: false, symbols: false }} />);
    openMulti();
    fireEvent.click(screen.getByRole("option", { name: "Numbers" }));
    fireEvent.click(screen.getByRole("option", { name: "Lowercase" }));
    expect(out()).toMatchObject({ lower: false, upper: true, digits: true, symbols: false });
  });

  it("All and None switch every option", () => {
    render(<Harness start={{ lower: false, upper: false, digits: false, symbols: false }} />);
    openMulti();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(out()).toMatchObject({ lower: true, upper: true, digits: true, symbols: true });
    fireEvent.click(screen.getByRole("button", { name: "None" }));
    expect(out()).toMatchObject({ lower: false, upper: false, digits: false, symbols: false });
  });

  it("keeps a required confirmation as a normal checkbox, outside the multi-select", () => {
    render(<Harness start={{}} />);
    const box = document.getElementById("opt-agree");
    expect(box).toBeTruthy();
    expect(box!.closest('[data-testid="opt-multi"]')).toBeNull();
  });

  it("takes half the row, not the full width", () => {
    render(<Harness start={{}} />);
    expect(screen.getByTestId("opt-multi").className).not.toContain("col-span-2");
  });

  it("keeps Length as a number input", () => {
    render(<Harness start={{}} />);
    expect((screen.getByLabelText("Length") as HTMLInputElement).type).toBe("number");
  });
});
