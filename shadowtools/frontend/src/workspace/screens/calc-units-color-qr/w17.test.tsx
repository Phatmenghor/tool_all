import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UNIT_ENGINES } from "@/tools/client/units";
import type { LayoutProps } from "../../lib/types";
import { WordFrequencyOutput } from "../text-data-security/text-panels";
import { TEXT_ENGINES } from "@/tools/client/text";
import { toOutput } from "@/tools/client/shared/report";
import { UnitInput, unitReport } from "./units";
import { makeCtx } from "./ctx";
import type { Msg } from "./messages";

vi.mock("@/context/i18n-provider", () => ({
  useOptionalI18n: () => ({ locale: "en", t: (key: string) => key }),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ runner }: LayoutProps) => <pre>{runner.output?.text}</pre>,
}));

describe("W17 result controls", () => {
  it("swaps the current distance even while an older conversion is on screen", () => {
    const slug = "length-distance-converter";
    const setValues = vi.fn();
    const choices = [
      { value: "km", label: "Kilometre (km)" },
      { value: "m", label: "Metre (m)" },
    ];
    const options = [
      { name: "value", label: "Value" },
      { name: "from_unit", label: "From", options: choices },
      { name: "to_unit", label: "To", options: choices },
    ];
    const props = {
      detail: { tool: { slug }, definition: { options } },
      shape: { formFields: [] },
      session: { values: { value: "2.5", from_unit: "km", to_unit: "m" }, setValues },
      runner: { output: { json: { converted: "1000" } } },
    } as unknown as LayoutProps;
    render(<UnitInput {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "u.swapUnits" }));
    expect(setValues).toHaveBeenCalledWith({ value: "2500", from_unit: "m", to_unit: "km" });
    const swapped = UNIT_ENGINES[slug]({ text: "", options: setValues.mock.calls[0][0] });
    expect(swapped.answer).toBe("2.5 km");
  });

  it("shows the exact digits of a high-precision conversion on the result card", () => {
    const slug = "length-distance-converter";
    const result = UNIT_ENGINES[slug]({
      text: "",
      options: { value: "0.12345678901234567890123456789", from_unit: "km", to_unit: "m", digits: 30, all_units: false },
    });
    const label = (key: string) => key;
    const m: Msg = Object.assign(label, { label, val: label });
    render(<>{unitReport(makeCtx(slug, result, m, label, "en", "en-US", {}), {} as LayoutProps)}</>);
    expect(screen.getByTestId("hero-value")).toHaveTextContent("123.45678901234567890123456789 m");
  });

  it("keeps the chart and raw result tied to the completed run after edits", async () => {
    const slug = "word-frequency-counter";
    const run = vi.fn();
    const result = await TEXT_ENGINES[slug]({ text: "", options: { input: "pear apple pear", format: "table" } });
    const output = toOutput(slug, result);
    expect(output.meta?.words).toEqual([
      { rank: 1, word: "pear", count: 2, percent: 66.67 },
      { rank: 2, word: "apple", count: 1, percent: 33.33 },
    ]);
    const props = {
      engine: { run, outputLabel: "Result" },
      runner: { output, stale: true },
      session: { values: { input: "edited text", format: "json" } },
    } as unknown as LayoutProps;
    render(<WordFrequencyOutput {...props} />);
    expect(screen.getByText("pear")).toBeVisible();
    fireEvent.click(screen.getByTestId("wf-show-raw"));
    expect(screen.getByText(/pear\s+2\s+66\.67%/)).toBeVisible();
    expect(run).not.toHaveBeenCalled();
  });

  it("shows a localized empty chart when all words are filtered out", async () => {
    const slug = "word-frequency-counter";
    const result = await TEXT_ENGINES[slug]({ text: "", options: { input: "pear apple", minCount: 2 } });
    const props = {
      engine: { outputLabel: "Result" },
      runner: { output: toOutput(slug, result) },
    } as unknown as LayoutProps;
    render(<WordFrequencyOutput {...props} />);
    expect(screen.getByText("screens.tds.noWords")).toBeVisible();
  });
});
