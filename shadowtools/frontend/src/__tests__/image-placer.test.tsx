import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ImagePlacer } from "@/components/tools/pdf/image-placer";

vi.mock("@/tools/pdf/pdf-shared", () => ({
  renderPdfPagesToImages: vi.fn(async () => [{ filename: "p.png", blob: new Blob(["x"], { type: "image/png" }), width: 100, height: 141 }]),
  roundImageCorners: vi.fn(async (b: Blob) => b),
}));

beforeAll(() => {
  // jsdom never loads images: report a 2:1 stamp as soon as src is set
  Object.defineProperty(globalThis.Image.prototype, "src", {
    set(this: HTMLImageElement) {
      Object.defineProperty(this, "naturalWidth", { value: 200 });
      Object.defineProperty(this, "naturalHeight", { value: 100 });
      setTimeout(() => this.onload?.(new Event("load")), 0);
    },
    configurable: true,
  });
  globalThis.URL.createObjectURL ??= vi.fn(() => "blob:x");
  globalThis.URL.revokeObjectURL ??= vi.fn();
});

const pdf = new File(["%PDF"], "a.pdf", { type: "application/pdf" });
const png = new File(["png"], "l.png", { type: "image/png" });

describe("ImagePlacer", () => {
  it("asks for a PDF first", () => {
    render(<ImagePlacer pdf={null} image={null} pages="1" opacity={1} placement={{ xPercent: 10, yPercent: 10, widthPercent: 20 }} onChange={() => {}} />);
    expect(screen.getByText(/Add a PDF above/)).toBeInTheDocument();
  });

  it("nudges with the arrow keys and snaps to presets, inside the page", async () => {
    const onChange = vi.fn();
    render(<ImagePlacer pdf={pdf} image={png} pages="2-3" opacity={1} placement={{ xPercent: 10, yPercent: 10, widthPercent: 20 }} onChange={onChange} />);
    const stamp = await screen.findByTestId("image-placer-stamp");
    expect(screen.getByText(/Page 2 preview/)).toBeInTheDocument();
    fireEvent.keyDown(stamp, { key: "ArrowRight", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ xPercent: 15, yPercent: 10, widthPercent: 20 });
    fireEvent.keyDown(stamp, { key: "ArrowLeft", shiftKey: true });
    fireEvent.keyDown(stamp, { key: "ArrowLeft", shiftKey: true });
    fireEvent.keyDown(stamp, { key: "ArrowLeft", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ xPercent: 5, yPercent: 10, widthPercent: 20 });
    fireEvent.click(screen.getByRole("button", { name: "Bottom right" }));
    const last = onChange.mock.calls.at(-1)![0];
    expect(last.xPercent).toBe(75);
    expect(last.yPercent).toBeGreaterThan(80);
  });
});
