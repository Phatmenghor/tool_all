import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FileDropzone } from "@/components/tools/file-dropzone";

const file = (name: string, size = 100, type = "application/pdf") => new File([new Uint8Array(size)], name, { type });

function setup(props: Partial<React.ComponentProps<typeof FileDropzone>> = {}) {
  const onChange = vi.fn();
  const utils = render(<FileDropzone label="PDF file" accept={[".pdf"]} max={1} files={[]} onChange={onChange} maxFileMb={1} {...props} />);
  return { onChange, ...utils };
}

describe("FileDropzone", () => {
  it("is a keyboard-operable button with an accessible name and hint", () => {
    setup();
    const zone = screen.getByRole("button", { name: /PDF file: choose a file or drop here/i });
    expect(zone).toHaveAttribute("tabindex", "0");
    expect(screen.getByText(/\.pdf · up to 1 MB/)).toBeInTheDocument();
  });

  it("accepts a valid file chosen through the input", async () => {
    const { onChange, container } = setup();
    await userEvent.upload(container.querySelector("input[type=file]")!, file("a.pdf"));
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ name: "a.pdf" })]);
  });

  it("accepts files dropped on the zone", () => {
    const { onChange } = setup();
    fireEvent.drop(screen.getByRole("button"), { dataTransfer: { files: [file("dropped.pdf")] } });
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ name: "dropped.pdf" })]);
  });

  it.each([["*"], ["*/*"]])("accepts any file type when the accept list is %s", async (any) => {
    const { onChange, container } = setup({ accept: [any] });
    await userEvent.upload(container.querySelector("input[type=file]")!, file("hello.txt", 30, "text/plain"));
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ name: "hello.txt" })]);
    expect(screen.getByRole("alert")).toHaveTextContent("");
  });

  it.each([
    [["image/png"], "photo.png", "image/png", true],
    [["image/*"], "scan.dat", "image/webp", true],
    [["image/png"], "photo.jpg", "image/jpeg", false],
    [[".png", "image/*"], "x.png", "", true],
  ])("matches accept %j for %s (%s) -> accepted: %s", async (accept, name, type, ok) => {
    const { onChange, container } = setup({ accept: accept as string[] });
    fireEvent.drop(container.firstElementChild!.querySelector("[role=button]") ?? screen.getByRole("button"), {
      dataTransfer: { files: [file(name as string, 50, type as string)] },
    });
    expect(onChange).toHaveBeenCalledWith(ok ? [expect.objectContaining({ name })] : []);
  });

  it("rejects wrong extensions, empty and oversized files with an announced message", () => {
    const { onChange } = setup();
    fireEvent.drop(screen.getByRole("button"), {
      dataTransfer: { files: [file("a.exe"), file("empty.pdf", 0), file("big.pdf", 2 * 1024 * 1024)] },
    });
    expect(onChange).toHaveBeenCalledWith([]);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/a\.exe" is not supported/);
    expect(alert).toHaveTextContent(/empty\.pdf" is empty/);
    expect(alert).toHaveTextContent(/big\.pdf" is larger than 1 MB/);
  });

  it("limits the number of files and lets the user reorder and remove them", async () => {
    const files = [file("a.pdf"), file("b.pdf"), file("c.pdf")];
    const { onChange } = setup({ max: 3, files });
    await userEvent.click(screen.getByRole("button", { name: "Move a.pdf down" }));
    expect(onChange).toHaveBeenLastCalledWith([files[1], files[0], files[2]]);
    expect(screen.getByRole("button", { name: "Move a.pdf up" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Remove b.pdf" }));
    expect(onChange).toHaveBeenLastCalledWith([files[0], files[2]]);
  });

  it("refuses more files than allowed", () => {
    const { onChange } = setup({ max: 2, files: [file("a.pdf"), file("b.pdf")] });
    fireEvent.drop(screen.getByRole("button", { name: /choose files or drop here/i }), { dataTransfer: { files: [file("c.pdf")] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/up to 2 files/);
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ name: "a.pdf" }), expect.objectContaining({ name: "b.pdf" })]);
  });

  it("ignores interaction while disabled", async () => {
    const { onChange, container } = setup({ disabled: true });
    expect(container.querySelector("input[type=file]")).toBeDisabled();
    fireEvent.drop(screen.getByRole("button"), { dataTransfer: { files: [file("a.pdf")] } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("normalizes accept extensions and rejects extensionless or mismatched image types while keeping existing valid selection", () => {
    const { onChange, container, rerender } = setup({ label: "JPG images", accept: [".JPG", " .JPEG "] });
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    expect(input).toHaveAttribute("accept", ".jpg,.jpeg");

    // Accepts uppercase extension matching normalized rule
    fireEvent.drop(screen.getByRole("button"), { dataTransfer: { files: [file("PHOTO.JPG", 120, "image/jpeg")] } });
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ name: "PHOTO.JPG" })]);

    // Rerender with the accepted file selected, then drop extensionless "jpg" and wrong format "photo.png"
    const valid = file("PHOTO.JPG", 120, "image/jpeg");
    rerender(<FileDropzone label="JPG images" accept={[".jpg", ".jpeg"]} max={1} files={[valid]} onChange={onChange} maxFileMb={1} />);
    const dropzone = screen.getByRole("button", { name: /JPG images: choose a file or drop here/i });
    fireEvent.drop(dropzone, { dataTransfer: { files: [file("jpg", 120, "image/jpeg")] } });
    expect(onChange).toHaveBeenLastCalledWith([valid]);
    expect(screen.getByRole("alert")).toHaveTextContent(/"jpg" is not supported \(\.jpg, \.jpeg\)/);

    fireEvent.drop(dropzone, { dataTransfer: { files: [file("photo.png", 120, "image/png")] } });
    expect(onChange).toHaveBeenLastCalledWith([valid]);
    expect(screen.getByRole("alert")).toHaveTextContent(/"photo\.png" is not supported \(\.jpg, \.jpeg\)/);
  });
});
