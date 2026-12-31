import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { AppRemoteMultiSelect } from "../app-remote-multi-select";

type Page = { options: { value: string; label: string }[]; hasMore: boolean };
const opt = (n: number) => ({ value: `v${n}`, label: `Item ${n}` });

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

const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
const reachEnd = () =>
  act(async () => {
    const live = observers.filter((o) => o.el).at(-1)!;
    live.cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    await vi.advanceTimersByTimeAsync(0);
  });

function Harness({
  load,
  initial = [],
  labels,
}: {
  load: (q: string, p: number) => Promise<Page>;
  initial?: string[];
  labels?: Record<string, string>;
}) {
  const [v, setV] = useState(initial);
  return (
    <>
      <AppRemoteMultiSelect loadOptions={load} value={v} onChange={setV} initialLabels={labels} data-testid="ms" aria-label="Pick" />
      <output data-testid="out">{v.join(",")}</output>
    </>
  );
}
const open = async () => {
  fireEvent.click(screen.getByTestId("ms"));
  await flush();
};
const options = () => screen.queryAllByRole("option");

describe("AppRemoteMultiSelect", () => {
  it("loads the first page on open, not before", async () => {
    const load = vi.fn(async (): Promise<Page> => ({ options: [opt(1), opt(2)], hasMore: false }));
    render(<Harness load={load} />);
    await flush();
    expect(load).not.toHaveBeenCalled();
    await open();
    expect(load).toHaveBeenCalledWith("", 0, 20);
    expect(options().map((o) => o.textContent)).toEqual(["Item 1", "Item 2"]);
    expect(screen.getByRole("listbox").getAttribute("aria-multiselectable")).toBe("true");
  });

  it("debounces the search and ignores a stale response", async () => {
    const resolvers: Record<string, (p: Page) => void> = {};
    const load = vi.fn((q: string) =>
      q === "" ? Promise.resolve({ options: [opt(0)], hasMore: false }) : new Promise<Page>((r) => (resolvers[q] = r)),
    );
    render(<Harness load={load} />);
    await open();
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "a" } });
    await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
    fireEvent.change(input, { target: { value: "ab" } });
    await act(async () => void (await vi.advanceTimersByTimeAsync(249)));
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    expect(load).toHaveBeenLastCalledWith("ab", 0, 20);
    fireEvent.change(input, { target: { value: "abc" } });
    await act(async () => void (await vi.advanceTimersByTimeAsync(250)));
    await act(async () => resolvers["abc"]({ options: [opt(3)], hasMore: false }));
    await act(async () => resolvers["ab"]({ options: [opt(2)], hasMore: false }));
    expect(options().map((o) => o.textContent)).toEqual(["Item 3"]);
  });

  it("loads the next page when the end sentinel is reached", async () => {
    const load = vi.fn(async (_q: string, p: number): Promise<Page> =>
      p === 0 ? { options: [opt(1)], hasMore: true } : { options: [opt(2)], hasMore: false },
    );
    render(<Harness load={load} />);
    await open();
    expect(options()).toHaveLength(1);
    await reachEnd();
    expect(load).toHaveBeenLastCalledWith("", 1, 20);
    expect(options().map((o) => o.textContent)).toEqual(["Item 1", "Item 2"]);
    expect(observers.some((o) => o.el)).toBe(false);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("ticks and unticks and reports the values", async () => {
    render(<Harness load={async () => ({ options: [opt(1), opt(2), opt(3)], hasMore: false })} />);
    await open();
    fireEvent.click(screen.getByRole("option", { name: "Item 1" }));
    fireEvent.click(screen.getByRole("option", { name: "Item 3" }));
    expect(screen.getByTestId("out").textContent).toBe("v1,v3");
    expect(screen.getByRole("option", { name: "Item 1" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("option", { name: "Item 1" }));
    expect(screen.getByTestId("out").textContent).toBe("v3");
  });

  it("keeps the choice and its names across searches", async () => {
    const load = async (q: string): Promise<Page> => ({ options: q ? [opt(9)] : [opt(1), opt(2)], hasMore: false });
    render(<Harness load={load} />);
    await open();
    fireEvent.click(screen.getByRole("option", { name: "Item 2" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "x" } });
    await act(async () => void (await vi.advanceTimersByTimeAsync(250)));
    expect(options().map((o) => o.textContent)).toEqual(["Item 9"]);
    expect(screen.getByTestId("ms").textContent).toContain("Item 2");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
    await act(async () => void (await vi.advanceTimersByTimeAsync(250)));
    expect(screen.getByRole("option", { name: "Item 2" }).getAttribute("aria-selected")).toBe("true");
  });

  it("pins ticked values whose page is not loaded and uses initialLabels", async () => {
    render(<Harness load={async () => ({ options: [opt(1)], hasMore: false })} initial={["v50"]} labels={{ v50: "Fifty" }} />);
    expect(screen.getByTestId("ms").textContent).toBe("Fifty");
    await open();
    expect(options().map((o) => o.textContent)).toEqual(["Fifty", "Item 1"]);
  });

  it("shows an error and retries the failed page", async () => {
    let fail = true;
    const load = vi.fn(async (): Promise<Page> => {
      if (fail) throw new Error("boom");
      return { options: [opt(1)], hasMore: false };
    });
    render(<Harness load={load} />);
    await open();
    expect(screen.getByRole("alert")).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: /try again|retry/i }));
    await flush();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(options()).toHaveLength(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("works from the keyboard", async () => {
    render(<Harness load={async () => ({ options: [opt(1), opt(2)], hasMore: false })} />);
    await open();
    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Item 1" }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Item 2" }));
    fireEvent.click(document.activeElement!);
    expect(screen.getByTestId("out").textContent).toBe("v2");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: "Escape" });
    await flush();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("sums up the choice: names for two, a count for more", async () => {
    const { rerender } = render(
      <AppRemoteMultiSelect
        loadOptions={async () => ({ options: [], hasMore: false })}
        value={["a", "b"]}
        onChange={() => {}}
        initialLabels={{ a: "Alpha", b: "Beta" }}
        data-testid="ms"
      />,
    );
    expect(screen.getByTestId("ms").textContent).toBe("Alpha, Beta");
    rerender(
      <AppRemoteMultiSelect
        loadOptions={async () => ({ options: [], hasMore: false })}
        value={["a", "b", "c"]}
        onChange={() => {}}
        selectedLabel="chosen"
        data-testid="ms"
      />,
    );
    expect(screen.getByTestId("ms").textContent).toBe("3 chosen");
  });
});
