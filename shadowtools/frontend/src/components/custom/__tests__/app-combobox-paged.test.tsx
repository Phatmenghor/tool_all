import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AppCombobox, type AppComboboxProps } from "../app-combobox";

let observers: { cb: IntersectionObserverCallback; el?: Element }[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  observers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      entry: { cb: IntersectionObserverCallback; el?: Element };
      constructor(cb: IntersectionObserverCallback) {
        this.entry = { cb };
        observers.push(this.entry);
      }
      observe(el: Element) {
        this.entry.el = el;
      }
      disconnect() {
        this.entry.el = undefined;
      }
      unobserve() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const reachEnd = async () => {
  act(() => {
    observers
      .filter((o) => o.el)
      .at(-1)!
      .cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  });
  await wait();
};

const page = (query: string, n: number, hasMore: boolean) => ({
  options: [1, 2].map((i) => ({ value: `${query}v${n}-${i}`, label: `${query}Item ${n}-${i}` })),
  hasMore,
});
const loader = () => vi.fn(async (query: string, n: number) => page(query, n, n < 2));
const names = () => screen.queryAllByRole("option").map((o) => o.textContent);

const props = (over: Partial<AppComboboxProps>): AppComboboxProps => ({ value: "", onValueChange: () => {}, open: true, ...over });

it("appends the next page each time the end is reached and stops after the last one", async () => {
  const load = loader();
  render(<AppCombobox {...props({ loadOptions: load })} />);
  await wait();
  expect(names()).toHaveLength(2);
  await reachEnd();
  await reachEnd();
  expect(load.mock.calls.map((c) => c[1])).toEqual([0, 1, 2]);
  expect(names()).toHaveLength(6);
  expect(observers.filter((o) => o.el)).toHaveLength(0);
});

it("searches from the first page and pins the chosen value only while nothing is typed", async () => {
  const load = loader();
  render(<AppCombobox {...props({ loadOptions: load, value: "chosen", valueLabel: "Chosen tool" })} />);
  await wait();
  expect(names()[0]).toBe("Chosen tool");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "pdf" } });
  await wait(300);
  expect(load).toHaveBeenLastCalledWith("pdf", 0, 20);
  expect(names()).toEqual(["pdfItem 0-1", "pdfItem 0-2"]);
});

it("offers a retry after a failed page", async () => {
  const load = loader().mockRejectedValueOnce(new Error("offline"));
  render(<AppCombobox {...props({ loadOptions: load })} />);
  await wait();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await wait();
  expect(names()).toHaveLength(2);
});

it("keeps wheel and touch scrolling working inside a dialog's scroll lock", async () => {
  render(
    <Dialog open>
      <DialogContent>
        <DialogTitle>t</DialogTitle>
        <DialogDescription>d</DialogDescription>
        <AppCombobox {...props({ loadOptions: loader() })} />
      </DialogContent>
    </Dialog>,
  );
  await wait(50);
  const row = screen.getAllByRole("option")[0];
  expect(fireEvent.wheel(row, { deltaY: 100 })).toBe(true); // true = not cancelled
  expect(fireEvent.touchMove(row, { touches: [{ clientX: 0, clientY: 0 }], changedTouches: [{ clientX: 0, clientY: 0 }] })).toBe(true);
});
