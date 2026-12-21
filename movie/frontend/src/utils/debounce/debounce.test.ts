import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { debounce } from "@/utils/debounce/debounce";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("calls once with the latest arguments after the delay", () => {
  const fn = vi.fn();
  const d = debounce(fn, 100);
  d("a");
  d("b");
  vi.advanceTimersByTime(99);
  expect(fn).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(fn).toHaveBeenCalledTimes(1);
  expect(fn).toHaveBeenCalledWith("b");
});
