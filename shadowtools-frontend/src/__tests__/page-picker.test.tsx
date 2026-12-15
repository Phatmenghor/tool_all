import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PagePicker, pagesToSpec } from "@/components/tools/pdf/page-picker";

const file = new File([new Uint8Array([1])], "a.pdf", { type: "application/pdf" });

function Harness({ pages, auto = true, start = "" }: { pages: number; auto?: boolean; start?: string }) {
  const [v, setV] = useState(start);
  return (<><PagePicker file={file} pageCount={pages} mode="select" value={v} onChange={setV} autoSelectAll={auto} /><output data-testid="val">{v}</output></>);
}

describe("PagePicker", () => {
  it("selects every page by itself", () => {
    render(<Harness pages={10} />);
    expect(screen.getByTestId("val").textContent).toBe("1-10");
  });
  it("does not auto select when asked not to (delete)", () => {
    render(<Harness pages={10} auto={false} />);
    expect(screen.getByTestId("val").textContent).toBe("");
  });
  it("shows only the first 24 pages of a long PDF, then more on request", () => {
    render(<Harness pages={100} />);
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(24);
    expect(screen.getByTestId("page-picker-more").textContent).toContain("76 more pages");
    expect(screen.getByTestId("val").textContent).toBe("1-100");
    fireEvent.click(screen.getByRole("button", { name: /Show 24 more/ }));
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(48);
  });
  it("lets the user untick a page", () => {
    render(<Harness pages={5} />);
    fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(screen.getByTestId("val").textContent).toBe("1, 2, 4, 5");
  });
  it("writes page lists as ranges", () => {
    expect(pagesToSpec([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7, 8");
  });
});
