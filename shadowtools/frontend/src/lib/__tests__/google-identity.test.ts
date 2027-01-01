import { expect, it, vi } from "vitest";
import { loadGoogleIdentity } from "../google-identity";

it("times out a shared Google script and starts a fresh load on retry", async () => {
  vi.useFakeTimers();
  try {
    const pending = loadGoogleIdentity();
    expect(loadGoogleIdentity()).toBe(pending);
    const first = document.head.lastElementChild!;
    const rejection = expect(pending).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(15000);
    await rejection;
    expect(first.isConnected).toBe(false);
    const retry = loadGoogleIdentity();
    expect(retry).not.toBe(pending);
    document.head.lastElementChild!.dispatchEvent(new Event("error"));
    await expect(retry).rejects.toThrow();
  } finally {
    vi.useRealTimers();
  }
});
