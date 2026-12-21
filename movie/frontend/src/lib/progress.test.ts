import { describe, expect, it } from "vitest";
import { finishProgress, isRouteChange, startProgress } from "@/lib/progress";

describe("progress on the server", () => {
  it("does nothing without a window", () => {
    expect(() => startProgress()).not.toThrow();
    expect(() => finishProgress()).not.toThrow();
    expect(isRouteChange("/x")).toBe(false);
  });
});
