import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { HeaderFooterPlacer } from "@/components/tools/pdf/header-footer-placer";

vi.mock("@/tools/pdf/pdf-shared", () => ({
  renderPdfPagesToImages: vi.fn(async () => [{ filename: "p.png", blob: new Blob(["x"], { type: "image/png" }), width: 595, height: 842 }]),
  roundImageCorners: vi.fn(async (b: Blob) => b),
}));

beforeAll(() => {
  globalThis.URL.createObjectURL ??= vi.fn(() => "blob:x");
  globalThis.URL.revokeObjectURL ??= vi.fn();
  globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get() { return 400; } });
});

const pdf = new File(["%PDF"], "report.pdf", { type: "application/pdf" });
const texts = { headerLeft: "{filename}", headerCenter: "Title", headerRight: "", footerLeft: "", footerCenter: "Page {page} of {pages}", footerRight: "" };
const margins = { marginTop: 24, marginBottom: 24, marginLeft: 36, marginRight: 36 };

describe("HeaderFooterPlacer", () => {
  it("asks for a PDF first", () => {
    render(<HeaderFooterPlacer pdf={null} texts={texts} fontSize={10} color="#000" pages="" margins={margins} onChange={() => {}} />);
    expect(screen.getByText(/Add a PDF above/)).toBeInTheDocument();
  });

  it("fills placeholders and skips empty slots", async () => {
    render(<HeaderFooterPlacer pdf={pdf} pageCount={5} texts={texts} fontSize={10} color="#000" pages="" margins={margins} onChange={() => {}} />);
    expect(await screen.findByTestId("hf-headerLeft")).toHaveTextContent("report");
    expect(screen.getByTestId("hf-footerCenter")).toHaveTextContent("Page 1 of 5");
    expect(screen.queryByTestId("hf-headerRight")).toBeNull();
  });

  it("moves each margin with the arrow keys, inward and outward", async () => {
    const onChange = vi.fn();
    render(<HeaderFooterPlacer pdf={pdf} texts={texts} fontSize={10} color="#000" pages="" margins={margins} onChange={onChange} />);
    fireEvent.keyDown(await screen.findByTestId("hf-guide-marginTop"), { key: "ArrowDown", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ ...margins, marginTop: 34 });
    fireEvent.keyDown(screen.getByTestId("hf-guide-marginBottom"), { key: "ArrowUp" });
    expect(onChange).toHaveBeenLastCalledWith({ ...margins, marginBottom: 25 });
    fireEvent.keyDown(screen.getByTestId("hf-guide-marginRight"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith({ ...margins, marginRight: 35 });
    fireEvent.keyDown(screen.getByTestId("hf-guide-marginLeft"), { key: "ArrowLeft", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ ...margins, marginLeft: 26 });
  });
});
