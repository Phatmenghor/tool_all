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

  it("shows numbered buttons only, with the rest on request for long PDFs", () => {
    render(<Harness pages={100} />);
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(60);
    expect(screen.getByTestId("page-picker-more")).toHaveTextContent("40 more");
    expect(screen.getByTestId("val").textContent).toBe("1-100");
    expect(document.querySelector("img, canvas")).toBeNull();

    fireEvent.click(screen.getByTestId("page-picker-more"));
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(100);
    expect(screen.queryByTestId("page-picker-more")).not.toBeInTheDocument();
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
    expect(screen.getAllByRole("button", { name: /^Page \d+$/ })).toHaveLength(9);
  });

  it("has no per-page preview button", () => {
    render(<Harness pages={4} />);
    expect(screen.queryByTestId("preview-page-2")).not.toBeInTheDocument();
    expect(screen.getByTestId("val").textContent).toBe("1-4");
  });

  it("writes page lists as ranges", () => {
    expect(pagesToSpec([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7, 8");
  });
});
