/** A live form tool runs when its page opens; the "please fill in" message of an untouched form must not show as an error. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ToolDetail } from "@/features/categories";
import type { ClientTool } from "@/tools/types";
import { useToolRunner } from "../hooks/use-tool-runner";
import type { ToolSession, ToolShape } from "../lib/types";

const detail = {
  tool: { slug: "vcard-qr-generator" },
  definition: {
    options: [
      { name: "firstName", label: "First name", type: "text", default: "" },
      { name: "ecc", label: "Error correction", type: "select", default: "M", options: [{ value: "M", label: "Medium" }] },
    ],
  },
} as unknown as ToolDetail;
const engine = {
  liveRun: true,
  hideTextInput: true,
  run: async () => {
    throw new Error("Please fill in at least a name or an organization.");
  },
} as unknown as ClientTool;
const shape = {} as ToolShape;

async function errorFor(values: Record<string, string>) {
  vi.useFakeTimers();
  const session = { text: "", files: [], values, resetCount: 0 } as unknown as ToolSession;
  const { result } = renderHook(() => useToolRunner(detail, engine, shape, session, null));
  await act(() => vi.advanceTimersByTimeAsync(1000));
  return result.current.error;
}

describe("automatic run of a form tool", () => {
  afterEach(() => vi.useRealTimers());

  it("shows no error while every field is still empty or at its default", async () => {
    expect(await errorFor({ firstName: "", ecc: "M" })).toBeNull();
  });

  it("shows the error once the visitor has typed something", async () => {
    expect(await errorFor({ firstName: " ", ecc: "M" })).toBe("Please fill in at least a name or an organization.");
  });
});
