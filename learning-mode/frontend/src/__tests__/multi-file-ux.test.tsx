import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { FileDropzone } from "@/components/tools/file-dropzone";

const file = (name: string, size = 2048, type = "application/pdf") => new File([new Uint8Array(size)], name, { type });
describe("FileDropzone multi-file queue", () => {
  const setup = (files: File[] = [], props: Partial<React.ComponentProps<typeof FileDropzone>> = {}) => {
    const onChange = vi.fn();
    render(<FileDropzone label="PDF files" accept={[".pdf"]} max={50} files={files} onChange={onChange} maxFileMb={15} {...props} />);
    return onChange;
  };

  it("frames the limits as a badge line for multi-file tools", () => {
    setup();
    expect(screen.getByText("Up to 50 files · .pdf · 15 MB each")).toBeInTheDocument();
  });

  it("shows a summary strip with count and total size, and clears everything in one click", async () => {
    const files = [file("a.pdf", 1024 * 1024), file("b.pdf", 1024 * 1024), file("c.pdf", 1024 * 1024)];
    const onChange = setup(files);
    const summary = screen.getByTestId("queue-summary");
    expect(summary).toHaveTextContent("3 files ready");
    expect(summary).toHaveTextContent("3.0 MB total");
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("gives every row a type badge, a size pill, preview and remove buttons", () => {
    setup([file("report.pdf", 1536), file("other.pdf", 100)]);
    const rows = within(screen.getByRole("list", { name: "Selected files" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("pdf");
    expect(rows[0]).toHaveTextContent("1.5 KB");
    expect(within(rows[0]).getByRole("button", { name: "Preview report.pdf" })).toBeInTheDocument();
    expect(within(rows[0]).getByRole("button", { name: "Remove report.pdf" })).toBeInTheDocument();
  });

  it("uses the singular for one file and keeps single-file tools simple", () => {
    setup([file("only.pdf")], { max: 1 });
    expect(screen.getByTestId("queue-summary")).toHaveTextContent("1 file ready");
    expect(screen.queryByRole("button", { name: /Move only.pdf/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();
  });

  it("offers to add more files once some are queued", () => {
    setup([file("a.pdf")]);
    expect(screen.getByText("Add more files")).toBeInTheDocument();
  });
});
