import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { FileDropzone } from "@/components/tools/file-dropzone";

function Harness({ max = 1 }: { max?: number }) {
  const [files, setFiles] = useState<File[]>([]);
  return <FileDropzone label="Image" accept={[".png", ".jpg"]} max={max} files={files} onChange={setFiles} maxFileMb={200} />;
}

const png = () => new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], "photo.png", { type: "image/png" });

describe("Upload area", () => {
  it("shows a clean box: title and button, with formats and limits for screen readers only", () => {
    render(<Harness />);
    expect(screen.getByText("Drop your file here")).toBeTruthy();
    expect(screen.getByText("Choose file")).toBeTruthy();
    const hint = screen.getByText(/\.png, \.jpg · up to 200 MB/);
    expect(hint.className).toContain("sr-only");
    expect(screen.queryByText(/Choose PDF files/)).toBeNull();
  });

  it("after a file is added: slim replace bar, file card, no inline preview, Preview opens the modal", async () => {
    const { container } = render(<Harness />);
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [png()] } });

    expect(await screen.findByText("photo.png")).toBeTruthy();
    expect(screen.getByText("Replace file")).toBeTruthy();
    expect(screen.queryByText("Drop your file here")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Preview photo.png" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("multi-file tools say 'Add more files'", () => {
    const { container } = render(<Harness max={5} />);
    expect(screen.getByText("Drop your files here")).toBeTruthy();
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [png()] } });
    expect(screen.getByText("Add more files")).toBeTruthy();
  });
});
