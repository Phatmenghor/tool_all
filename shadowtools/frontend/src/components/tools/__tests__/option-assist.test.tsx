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

describe("help for an expression option", () => {
  it("keeps only the button inline and asks for input in the modal", () => {
    render(<Form text="" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /How to use/ }));
    expect(screen.getByRole("dialog").textContent).toContain("press Sample");
  });

  it("fills the box from a field chip or a modal example and shows the value", () => {
    render(<Form text='{"accounts":[{"amount":500}]}' />);
    const box = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "accounts" }));
    expect(box.value).toBe("accounts");
    fireEvent.click(screen.getByRole("button", { name: /How to use/ }));
    fireEvent.click(screen.getByRole("button", { name: "len(accounts)" }));
    expect(screen.getByTestId("opt-assist-value").textContent).toBe("len(accounts)");
  });
});
