// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import type { OptionField } from "@/features/categories";
import { OptionInputProvider } from "../option-assist";
import { OptionsForm, type OptionValues } from "../options-form";

const FIELDS: OptionField[] = [{ name: "expression", label: "Expression", type: "text" }];

function Form({ text }: { text: string }) {
  const [values, setValues] = useState<OptionValues>({});
  const [input, setInput] = useState(text);
  return (
    <OptionInputProvider
      value={{
        slug: "json-expression-evaluator",
        text: input,
        sample: '{"accounts":[{"amount":500},{"amount":2}]}',
        useData: setInput,
        run: async (options, data) => {
          const engines = await loadCategoryEngines("json-tools");
          const out = await engines["json-expression-evaluator"]({ text: data, options: { ...options, input: data }, files: [] });
          return { text: (out as { text: string }).text };
        },
      }}
    >
      <OptionsForm fields={FIELDS} values={values} onChange={setValues} />
    </OptionInputProvider>
  );
}

describe("help for an expression option", () => {
  it("keeps only the button under the box", () => {
    render(<Form text='{"accounts":[{"amount":500}]}' />);
    expect(screen.getByTestId("opt-assist-expression").textContent).toBe("How to use");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the sample with real lines and results when the input is empty", async () => {
    render(<Form text="" />);
    fireEvent.click(screen.getByRole("button", { name: /How to use/ }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Sample data");
    await waitFor(() => expect(dialog.textContent).toContain("→ 502"));
    fireEvent.click(screen.getByRole("button", { name: "Use sum(accounts.amount)" }));
    expect(screen.getByTestId("opt-assist-value").textContent).toBe("sum(accounts.amount)");
    expect((screen.getByRole("textbox", { hidden: true }) as HTMLInputElement).value).toBe("sum(accounts.amount)");
    fireEvent.click(screen.getByRole("button", { name: "Use this data" }));
    expect(dialog.textContent).toContain("Your data");
    expect(screen.getByRole("button", { name: "Copy sum(accounts.amount)" })).toBeTruthy();
  });
});
