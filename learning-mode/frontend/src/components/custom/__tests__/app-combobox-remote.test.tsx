import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppCombobox } from "../app-combobox";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("reports the typed text to the newest onSearchChange, not the one from the first render", () => {
  const first = vi.fn();
  const second = vi.fn();
  const props = { options: [], value: "", onValueChange: () => {}, open: true, onOpenChange: () => {} };
  const { rerender } = render(<AppCombobox {...props} onSearchChange={first} />);
  rerender(<AppCombobox {...props} onSearchChange={second} />);
  act(() => {
    vi.advanceTimersByTime(300);
  });
  expect(second).toHaveBeenCalledWith("");
  expect(first).not.toHaveBeenCalled();
});

it("does not search when no onSearchChange is given", () => {
  const props = { options: [], value: "", onValueChange: () => {} };
  expect(() => {
    render(<AppCombobox {...props} />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
  }).not.toThrow();
});
