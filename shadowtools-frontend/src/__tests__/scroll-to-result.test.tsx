import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useScrollToResult } from "@/hooks/use-scroll-to-result";

function Probe({ active }: { active: boolean }) {
  const ref = useScrollToResult<HTMLDivElement>(active);
  return <div ref={ref} data-testid="r" />;
}

describe("useScrollToResult", () => {
  it("scrolls the result into view once it becomes active", async () => {
    const spy = vi.fn();
    (Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = spy;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { cb(0); return 1; });
    const { rerender } = render(<Probe active={false} />);
    expect(spy).not.toHaveBeenCalled();
    rerender(<Probe active />);
    expect(spy).toHaveBeenCalledWith({ behavior: expect.any(String), block: "start" });
    vi.unstubAllGlobals();
  });
});
