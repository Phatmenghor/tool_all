import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppMarginInput } from "@/components/custom/app-margin-input";
import { Input } from "@/components/ui/input";

const value = { top: "" as const, right: 36, bottom: 24, left: 36 };

describe("AppMarginInput", () => {
  it("sets one side and keeps the others", () => {
    const onChange = vi.fn();
    render(<AppMarginInput idPrefix="opt-margin" value={value} defaults={{ top: 24 }} onChange={onChange} />);
    expect(screen.getByLabelText(/Top margin/)).toHaveAttribute("placeholder", "24");
    expect(screen.getByLabelText(/Top margin/)).toHaveAttribute("id", "opt-marginTop");
    fireEvent.change(screen.getByTestId("margin-right"), { target: { value: "50" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...value, right: 50 });
  });
  it("links all sides and clamps to max", () => {
    const onChange = vi.fn();
    render(<AppMarginInput idPrefix="m" value={value} max={100} onChange={onChange} />);
    fireEvent.click(screen.getByTestId("margin-link"));
    fireEvent.change(screen.getByTestId("margin-left"), { target: { value: "500" } });
    expect(onChange).toHaveBeenLastCalledWith({ top: 100, right: 100, bottom: 100, left: 100 });
  });
  it("lets a side be cleared back to its default", () => {
    const onChange = vi.fn();
    render(<AppMarginInput idPrefix="m" value={value} onChange={onChange} />);
    fireEvent.change(screen.getByTestId("margin-bottom"), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...value, bottom: "" });
  });
});

describe("number Input", () => {
  it("drops focus on mouse wheel so the value does not change, and has no spinners", () => {
    render(<Input type="number" defaultValue="5" data-testid="n" />);
    const n = screen.getByTestId("n");
    n.focus();
    fireEvent.wheel(n, { deltaY: -100 });
    expect(document.activeElement).not.toBe(n);
    expect(n.className).toContain("[appearance:textfield]");
  });
});
