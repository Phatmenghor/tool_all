import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TextPlacer } from "@/components/tools/pdf/text-placer";

vi.mock("@/tools/pdf/pdf-shared", () => ({
  renderPdfPagesToImages: vi.fn(async () => [{ filename: "p.png", blob: new Blob(["x"], { type: "image/png" }), width: 794, height: 1123 }]),
  roundImageCorners: vi.fn(async (b: Blob) => b),
}));

beforeAll(() => {
  globalThis.URL.createObjectURL ??= vi.fn(() => "blob:x");
  globalThis.URL.revokeObjectURL ??= vi.fn();
  globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
  // jsdom has no layout: give the preview a real width so the text gets a font size
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get() { return 400; } });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get() { return 566; } });
});

const pdf = new File(["%PDF"], "a.pdf", { type: "application/pdf" });

describe("TextPlacer", () => {
  it("asks for a PDF first", () => {
    render(<TextPlacer pdf={null} text="Hi" color="#000" pages="" placement={{ xPercent: 10, yPercent: 10, fontSize: 16 }} onChange={() => {}} />);
    expect(screen.getByText(/Add a PDF above/)).toBeInTheDocument();
  });

  it("shows the text in its colour and moves / resizes it with the keyboard", async () => {
    const onChange = vi.fn();
    render(<TextPlacer pdf={pdf} text="APPROVED" color="#ff0000" pages="3" placement={{ xPercent: 10, yPercent: 10, fontSize: 16 }} onChange={onChange} />);
    const t = await screen.findByTestId("text-placer-text");
    expect(t).toHaveTextContent("APPROVED");
    expect(screen.getByText(/Page 3 preview/)).toBeInTheDocument();
    fireEvent.keyDown(t, { key: "ArrowDown", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ xPercent: 10, yPercent: 15, fontSize: 16 });
    fireEvent.keyDown(t, { key: "+" });
    expect(onChange).toHaveBeenLastCalledWith({ xPercent: 10, yPercent: 10, fontSize: 17 });
    fireEvent.click(screen.getByRole("button", { name: "Top left" }));
    expect(onChange).toHaveBeenLastCalledWith({ xPercent: 5, yPercent: 5, fontSize: 16 });
  });

  it("shows a hint while the text is empty", async () => {
    render(<TextPlacer pdf={pdf} text="  " color="#000" pages="" placement={{ xPercent: 10, yPercent: 10, fontSize: 16 }} onChange={() => {}} />);
    expect(await screen.findByTestId("text-placer-text")).toHaveTextContent("Your text");
  });
});
