import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useActiveSection } from "../use-active-section";

type Entry = { isIntersecting: boolean; target: { id: string } };
let callback: (entries: Entry[]) => void = () => {};
const observed: string[] = [];
const disconnect = vi.fn();

beforeEach(() => {
  observed.length = 0;
  disconnect.mockClear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: (entries: Entry[]) => void) {
        callback = cb;
      }
      observe(el: Element) {
        observed.push(el.id);
      }
      disconnect = disconnect;
    },
  );
  document.body.innerHTML = '<div id="a"></div><div id="b"></div><div id="c"></div>';
});
afterEach(() => vi.unstubAllGlobals());

it("observes the sections and reports the first visible one", () => {
  const { result } = renderHook(() => useActiveSection(["a", "b"]));
  expect(observed).toEqual(["a", "b"]);
  act(() => callback([{ isIntersecting: true, target: { id: "b" } }]));
  expect(result.current).toBe("b");
  act(() => callback([{ isIntersecting: true, target: { id: "a" } }]));
  expect(result.current).toBe("a");
});

it("keeps the same observer when a new array with the same ids is passed, and rebuilds when ids change", () => {
  const { rerender } = renderHook(({ ids }) => useActiveSection(ids), { initialProps: { ids: ["a", "b"] } });
  rerender({ ids: ["a", "b"] });
  expect(disconnect).not.toHaveBeenCalled();
  rerender({ ids: ["a", "c"] });
  expect(disconnect).toHaveBeenCalledTimes(1);
  expect(observed).toEqual(["a", "b", "a", "c"]);
});
