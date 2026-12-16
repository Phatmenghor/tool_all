import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/tools/pdf/pdf-shared", async () => {
  const actual = await vi.importActual<typeof import("@/tools/pdf/pdf-shared")>("@/tools/pdf/pdf-shared");
  return {
    ...actual,
    renderPdfPagesToImages: vi.fn(async () => [
      {
        blob: new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }),
        width: 200,
        height: 280,
      },
    ]),
  };
});

import { PagePicker, pagesToSpec, type PagePickerFileItem } from "@/components/tools/pdf/page-picker";

const file = new File([new Uint8Array([1])], "a.pdf", { type: "application/pdf" });

function Harness({
  pages,
  auto = true,
  start = "",
  items,
}: {
  pages: number;
  auto?: boolean;
  start?: string;
  items?: PagePickerFileItem[];
}) {
  const [v, setV] = useState(start);
  return (
    <>
      <PagePicker file={file} pageCount={pages} items={items} mode="select" value={v} onChange={setV} autoSelectAll={auto} />
      <output data-testid="val">{v}</output>
    </>
  );
}

describe("PagePicker", () => {
  beforeEach(() => {
    if (typeof URL.createObjectURL !== "function") URL.createObjectURL = vi.fn(() => "blob:page-preview");
    if (typeof URL.revokeObjectURL !== "function") URL.revokeObjectURL = vi.fn();
  });

  it("selects every page by itself", () => {
    render(<Harness pages={4} />);
    expect(screen.getByTestId("val").textContent).toBe("1-4");
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(4);
    expect(screen.queryByTestId("page-picker-more")).not.toBeInTheDocument();
  });

  it("does not auto select when asked not to (delete)", () => {
    render(<Harness pages={4} auto={false} />);
    expect(screen.getByTestId("val").textContent).toBe("");
  });

  it("shows 1 line with '...' last slot when pages overflow, then expands and collapses back to 1 line", () => {
    render(<Harness pages={100} />);
    // Default row capacity = 6 -> 5 page cards + 1 '...' overflow slot on the single line.
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(5);
    expect(screen.getByTestId("page-picker-more")).toHaveTextContent("+95 more");
    expect(screen.getByTestId("val").textContent).toBe("1-100");

    // Click '...' slot -> expands to 24 cards with Show 24 more & Show 1 line buttons.
    fireEvent.click(screen.getByTestId("page-picker-more"));
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(24);
    expect(screen.getByTestId("page-picker-more").textContent).toContain("76 more pages");

    fireEvent.click(screen.getByRole("button", { name: /Show 24 more/ }));
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(48);

    fireEvent.click(screen.getByRole("button", { name: /Show 1 line/ }));
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(5);
  });

  it("lets the user untick a page", () => {
    render(<Harness pages={5} />);
    fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(screen.getByTestId("val").textContent).toBe("1, 2, 4, 5");
  });

  it("lets multi-PDF uploads switch which PDF is previewed", () => {
    const multi: PagePickerFileItem[] = [
      { id: "1", name: "first.pdf", file: new File([new Uint8Array([1])], "first.pdf"), pageCount: 3 },
      { id: "2", name: "second.pdf", file: new File([new Uint8Array([2])], "second.pdf"), pageCount: 9 },
      { id: "3", name: "third.pdf", file: new File([new Uint8Array([3])], "third.pdf"), pageCount: 12 },
    ];
    render(<Harness pages={3} items={multi} />);
    expect(screen.getByTestId("page-picker-pdf-count")).toHaveTextContent("PDF 1 of 3");
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(3);

    fireEvent.click(screen.getByTestId("page-picker-pdf-select"));
    fireEvent.click(screen.getByRole("option", { name: /second\.pdf/i }));

    expect(screen.getByTestId("page-picker-pdf-count")).toHaveTextContent("PDF 2 of 3");
    // 9 pages overflows the 6-card single line -> 5 page cards + '...' overflow card.
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(5);
    expect(screen.getByTestId("page-picker-more")).toHaveTextContent("+4 more");
  });

  it("opens full-page review modal without toggling selection, navigates pages, and toggles selection inside the modal", async () => {
    render(<Harness pages={4} />);
    fireEvent.click(screen.getByTestId("preview-page-2"));

    // Value remains 1-4 (clicking preview does not untick page 2).
    expect(screen.getByTestId("val").textContent).toBe("1-4");
    expect(await screen.findByText("Page 2 of 4")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("preview-modal-page-image")).toBeInTheDocument());

    // Navigate to page 3 and untick it from inside the review modal.
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Page 3 of 4")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("preview-modal-toggle"));
    expect(screen.getByTestId("val").textContent).toBe("1, 2, 4");
  });

  it("writes page lists as ranges", () => {
    expect(pagesToSpec([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7, 8");
  });
});
