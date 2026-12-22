import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { OptionsForm, type OptionValues } from "@/components/tools/options-form";
import { presetsFor } from "@/lib/option-presets";
import type { OptionField } from "@/features/catalogs";

const fields: OptionField[] = [
  { name: "length", label: "Length", type: "number", default: 16, min: 4, max: 128 },
  { name: "notes", label: "Notes", type: "number" },
];

function Harness() {
  const [v, setV] = useState<OptionValues>({});
  return (<><OptionsForm fields={fields} values={v} onChange={setV} /><output data-testid="out">{JSON.stringify(v)}</output></>);
}

describe("number inputs in OptionsForm", () => {
  it("renders Length and other number fields as clean inputs without quick-select preset chips", () => {
    render(<Harness />);
    expect(screen.queryByTestId("preset-chips")).not.toBeInTheDocument();
    const lenInput = screen.getByLabelText("Length") as HTMLInputElement;
    expect(lenInput.type).toBe("number");
    fireEvent.change(lenInput, { target: { value: "24" } });
    expect(JSON.parse(screen.getByTestId("out").textContent!).length).toBe("24");
  });

  it("keeps presetsFor helper pure and clamped when called directly", () => {
    expect(presetsFor({ name: "length", type: "number" }).map((p) => p.value)).toEqual([8, 12, 16, 24, 32, 64]);
    expect(presetsFor({ name: "length", type: "number", min: 10, max: 30 }).map((p) => p.value)).toEqual([12, 16, 24]);
    expect(presetsFor({ name: "mystery", type: "number" })).toEqual([]);
  });
});
