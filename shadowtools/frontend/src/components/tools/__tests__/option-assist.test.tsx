// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { OptionField } from "@/features/categories";
import { OptionInputProvider } from "../option-assist";
import { OptionsForm, type OptionValues } from "../options-form";

const FIELDS: OptionField[] = [{ name: "expression", label: "Expression", type: "text" }];

function Form({ text }: { text: string }) {
  const [values, setValues] = useState<OptionValues>({});
  return (
    <OptionInputProvider value={{ slug: "json-expression-evaluator", text }}>
      <OptionsForm fields={FIELDS} values={values} onChange={setValues} />
    </OptionInputProvider>
  );
}

describe("help under an expression option", () => {
  it("asks for input first", () => {
    render(<Form text="" />);
    expect(screen.getByTestId("opt-assist-expression").textContent).toContain("press Sample");
  });

  it("fills the box from a field or an example", () => {
    render(<Form text='{"accounts":[{"amount":500}]}' />);
    const box = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "sum(accounts.amount)" }));
    expect(box.value).toBe("sum(accounts.amount)");
    fireEvent.click(screen.getByRole("button", { name: "accounts" }));
    expect(box.value).toBe("accounts");
  });
});
