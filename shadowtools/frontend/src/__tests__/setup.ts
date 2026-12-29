import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup, configure } from "@testing-library/react";

// waitFor and findBy wait up to 10 s instead of 1 s so slow, loaded machines do not fail on timing alone
configure({ asyncUtilTimeout: 10000 });

afterEach(() => cleanup());

// jsdom lacks these browser APIs used by Radix UI components
class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;
// Tests may opt into the node environment, where there is no DOM to patch.
if (typeof Element !== "undefined") {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
}

// Newer Node versions ship an experimental global localStorage that shadows jsdom's and is unusable without a file;
// install a plain in-memory Storage so components reading localStorage behave the same on every Node version.
if (typeof window !== "undefined" && typeof window.localStorage?.getItem !== "function") {
  const store = new Map<string, string>();
  const memory: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => store.get(k) ?? null,
    key: (i) => Array.from(store.keys())[i] ?? null,
    removeItem: (k) => {
      store.delete(k);
    },
    setItem: (k, v) => {
      store.set(k, String(v));
    },
  };
  Object.defineProperty(window, "localStorage", { value: memory, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: memory, configurable: true });
}
