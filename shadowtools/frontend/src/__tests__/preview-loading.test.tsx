import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FilePreviewModal } from "@/components/tools/file-preview-modal";
import { PreviewLoader } from "@/components/tools/preview-loader";

describe("PreviewLoader", () => {
  it("shows the active step with its percent, and earlier steps as done", () => {
    render(
      <PreviewLoader
        filename="deck.pptx"
        steps={[
          { label: "Downloading result", status: "done" },
          { label: "Drawing slides", status: "active", pct: 40 },
        ]}
      />,
    );
    expect(screen.getByTestId("preview-loader-label").textContent).toBe("Drawing slides40%");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("40");
    expect(screen.getByTestId("preview-steps").textContent).toContain("Downloading result");
  });

  it("runs an indeterminate bar when the step cannot measure itself", () => {
    render(<PreviewLoader filename="a.docx" steps={[{ label: "Rendering pages on the server", status: "active" }]} />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBeNull();
    expect(screen.queryByTestId("preview-steps")).toBeNull();
  });
});

describe("FilePreviewModal with a file that still has to be fetched", () => {
  it("opens at once, shows the download step with progress, then the content", async () => {
    let finish!: (b: Blob) => void;
    let report!: (pct: number) => void;
    const loadFile = (onProgress: (pct: number) => void) =>
      new Promise<Blob>((resolve) => {
        report = onProgress;
        finish = resolve;
      });
    render(<FilePreviewModal target={{ filename: "notes.txt", loadFile }} onClose={() => {}} />);

    expect(await screen.findByTestId("preview-loader")).toBeTruthy();
    expect(screen.getByTestId("preview-loader-label").textContent).toContain("Downloading result");
    report(55);
    await waitFor(() => expect(screen.getByTestId("preview-loader-label").textContent).toContain("55%"));

    finish(new Blob(["hello from the result"], { type: "text/plain" }));
    expect(await screen.findByText("hello from the result")).toBeTruthy();
    expect(screen.queryByTestId("preview-loader")).toBeNull();
  });

  it("shows a clear error when the download fails", async () => {
    const loadFile = () => Promise.reject(new Error("The result could not be downloaded for the preview. Try Download instead."));
    render(<FilePreviewModal target={{ filename: "out.pdf", loadFile }} onClose={() => {}} />);
    expect(await screen.findByText(/could not be downloaded/)).toBeTruthy();
  });
});
