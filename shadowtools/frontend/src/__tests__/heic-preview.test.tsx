import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const decodeImageEx = vi.fn();
const encodeImageEx = vi.fn();
vi.mock("@/tools/client/image/common", () => ({
  decodeImageEx: (...a: unknown[]) => decodeImageEx(...a),
  encodeImageEx: (...a: unknown[]) => encodeImageEx(...a),
}));

import { FilePreviewModal } from "@/components/tools/file-preview-modal";

describe("FilePreviewModal HEIC/HEIF preview", () => {
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:heic-jpg-preview");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
    vi.clearAllMocks();
  });

  it("decodes .heic files in the browser, renders the JPEG preview, and caches per Blob", async () => {
    decodeImageEx.mockResolvedValue({ frames: [{ width: 2, height: 2, rgba: new Uint8Array(16) }] });
    encodeImageEx.mockResolvedValue({ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), ext: "jpg", mime: "image/jpeg" });

    const heicFile = new File([new Uint8Array([0, 0, 0, 24])], "sample.heic", { type: "image/heic" });
    const { rerender } = render(<FilePreviewModal target={{ filename: "sample.heic", file: heicFile }} onClose={vi.fn()} />);

    const img = await waitFor(() => screen.getByRole("img", { name: "sample.heic" }));
    expect(img).toHaveAttribute("src", "blob:heic-jpg-preview");
    expect(decodeImageEx).toHaveBeenCalledTimes(1);

    // Reopening the same File object reuses the WeakMap cache without decoding again
    rerender(<FilePreviewModal target={null} onClose={vi.fn()} />);
    rerender(<FilePreviewModal target={{ filename: "sample.heic", file: heicFile }} onClose={vi.fn()} />);
    await waitFor(() => screen.getByRole("img", { name: "sample.heic" }));
    expect(decodeImageEx).toHaveBeenCalledTimes(1);
  });

  it("falls back cleanly to the HEIC info card when decoding fails", async () => {
    decodeImageEx.mockRejectedValue(new Error("damaged"));
    const heicFile = new File([new Uint8Array([1, 2, 3, 4])], "broken.heic", { type: "image/heic" });
    render(<FilePreviewModal target={{ filename: "broken.heic", file: heicFile }} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/cannot show the content/i)).toBeInTheDocument());
  });
});
