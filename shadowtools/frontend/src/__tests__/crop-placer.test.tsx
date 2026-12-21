import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CropPlacer } from "@/components/tools/pdf/crop-placer";
import { AppMarginInput } from "@/components/custom/app-margin-input";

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

const pdf = new File(["%PDF"], "a.pdf", { type: "application/pdf" });
const trim = { top: 24, right: 24, bottom: 24, left: 24 };

describe("CropPlacer", () => {
  it("asks for a PDF first", () => {
    render(<CropPlacer pdf={null} pages="" trim={trim} onChange={() => {}} />);
    expect(screen.getByText(/Add a PDF above/)).toBeInTheDocument();
  });
  it("shows the kept size and trims a side with the keys", async () => {
    const onChange = vi.fn();
    render(<CropPlacer pdf={pdf} pages="" trim={trim} onChange={onChange} />);
    expect(await screen.findByTestId("crop-kept")).toBeInTheDocument();
    expect(screen.getByTestId("crop-placer")).toHaveTextContent(/keeps \d+ × \d+ pt \(\d+ × \d+ mm\)/);
    fireEvent.keyDown(screen.getByTestId("crop-edge-left"), { key: "ArrowRight", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ ...trim, left: 34 });
    fireEvent.keyDown(screen.getByTestId("crop-edge-top"), { key: "ArrowUp" });
    expect(onChange).toHaveBeenLastCalledWith({ ...trim, top: 23 });
  });
});

describe("AppMarginInput presets", () => {
  it("sets all sides and marks the active preset", () => {
    const onChange = vi.fn();
    render(<AppMarginInput idPrefix="m" value={{ top: "", right: "", bottom: "", left: "" }} defaults={{ top: 36, right: 36, bottom: 36, left: 36 }}
      presets={[{ label: "None", value: 0 }, { label: "Medium", value: 36 }]} onChange={onChange} />);
    expect(screen.getByTestId("margin-preset-36")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("margin-preset-0"));
    expect(onChange).toHaveBeenLastCalledWith({ top: 0, right: 0, bottom: 0, left: 0 });
  });
});
