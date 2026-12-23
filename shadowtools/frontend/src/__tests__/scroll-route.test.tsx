import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";

let path = "/admin/tools";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
import { ScrollToTopOnRouteChange } from "@/components/shared/common/scroll-to-top-on-route-change";

describe("ScrollToTopOnRouteChange", () => {
  beforeEach(() => {
    path = "/admin/tools";
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });

  it("leaves the first load alone, then goes to the top on a new page", () => {
    const { rerender } = render(<ScrollToTopOnRouteChange />);
    expect(window.scrollTo).not.toHaveBeenCalled();
    path = "/admin/tools/markdown-to-pdf";
    rerender(<ScrollToTopOnRouteChange />);
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
  });

  it("does not jump on back / forward", () => {
    const { rerender } = render(<ScrollToTopOnRouteChange />);
    window.dispatchEvent(new PopStateEvent("popstate"));
    path = "/admin/tools/markdown-to-pdf";
    rerender(<ScrollToTopOnRouteChange />);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
