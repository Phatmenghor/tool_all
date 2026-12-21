import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { FilePreviewModal } from "@/components/tools/file-preview-modal";

describe("FilePreviewModal HEIC/HEIF preview", () => {
  const origFetch = globalThis.fetch;
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:heic-jpg-preview");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  });

  it("converts .heic files via heic-to-jpg job endpoint, renders the JPEG preview, and caches per Blob", async () => {
    const jpgBlob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/public/jobs")) {
        return new Response(JSON.stringify({ success: true, data: { downloadUrl: "/api/v1/public/jobs/j1/download" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(jpgBlob, { status: 200, headers: { "Content-Type": "image/jpeg" } });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const heicFile = new File([new Uint8Array([0, 0, 0, 24])], "sample.heic", { type: "image/heic" });
    const { rerender } = render(
      <FilePreviewModal
        target={{ filename: "sample.heic", file: heicFile }}
        onClose={vi.fn()}
      />,
    );

    const img = await waitFor(() => screen.getByRole("img", { name: "sample.heic" }));
    expect(img).toHaveAttribute("src", "blob:heic-jpg-preview");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Reopening the same File object reuses WeakMap cache without extra network requests
    rerender(<FilePreviewModal target={null} onClose={vi.fn()} />);
    rerender(<FilePreviewModal target={{ filename: "sample.heic", file: heicFile }} onClose={vi.fn()} />);
    await waitFor(() => screen.getByRole("img", { name: "sample.heic" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back cleanly to the HEIC info card when conversion fails", async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ success: false }), { status: 503 })) as typeof fetch;
    const heicFile = new File([new Uint8Array([1, 2, 3, 4])], "offline.heic", { type: "image/heic" });

    render(
      <FilePreviewModal
        target={{ filename: "offline.heic", file: heicFile }}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByText(/cannot show the content/i)).toBeInTheDocument());
  });
});
