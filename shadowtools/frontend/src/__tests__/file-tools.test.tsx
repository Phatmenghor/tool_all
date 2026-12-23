import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { KeyValueReport, reportStyleFor } from "@/components/tools/key-value-report";
import { CatalogIcon } from "@/components/site/catalog-icon";
import type { ToolDefinitionJson } from "@/features/catalogs";
import { devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { FILE_GROUPS, FILE_TOOL_SLUGS, fileExtraKey, fileGroupOf } from "@/lib/file-tools";
import { toolVisual } from "@/lib/tool-visual";

const SLUGS = Object.values(FILE_GROUPS).flat();
const KHMER = /[ក-៿]/;
const ANY = ["*"];

const fileDef = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({
  files: { label: "Files", accept: ANY, min: 1, max: 1 },
  options: [{ name: "level", label: "Compression", type: "select", default: "6", options: [{ value: "1", label: "Fast" }, { value: "6", label: "Balanced" }] }],
  output: "zip",
  ...over,
});

describe("File & Archive Tools classification", () => {
  it("has exactly 28 unique slugs across four groups", () => {
    expect(SLUGS).toHaveLength(28);
    expect(new Set(SLUGS).size).toBe(28);
    expect(FILE_TOOL_SLUGS.size).toBe(28);
    expect(Object.fromEntries(Object.entries(FILE_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({ archives: 9, tabular: 6, inspect: 6, utilities: 7 });
  });

  it("never overlaps PDF, Image, Developer or Text tools", () => {
    for (const slug of SLUGS) {
      expect(imageGroupOf(slug), slug).toBeNull();
      expect(devGroupOf(slug), slug).toBeNull();
      expect(textGroupOf(slug), slug).toBeNull();
    }
    expect(fileGroupOf("merge-pdf")).toBeNull();
    expect(fileGroupOf("jpg-to-png")).toBeNull();
    expect(fileGroupOf("json-formatter")).toBeNull();
    expect(fileGroupOf("remove-extra-spaces")).toBeNull();
    expect(fileGroupOf("sqlite-db-inspector")).toBe("utilities");
    expect(fileExtraKey("zip-to-tar-gz")).toBe("zipToTarGz");
    expect(fileExtraKey("base64-file-decoder")).toBe("base64FileDecoder");
  });
});

describe("File & Archive Tools icons", () => {
  it("gives every tool its own icon family and a gradient from its group", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(20);
    expect(toolVisual("create-zip-archive").gradient).not.toBe(toolVisual("csv-to-excel").gradient);
  });

  it("keeps PDF, Image, Developer and Text visuals unchanged", () => {
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
    expect(toolVisual("pdf-to-word").gradient).toContain("214");
    expect(toolVisual("compress-image").Icon).toBeTruthy();
    expect(toolVisual("json-formatter").Icon).toBeTruthy();
    expect(toolVisual("reverse-text").Icon).toBeTruthy();
  });

  it("shows the File & Archive catalog with its own icon", () => {
    const { container } = render(<CatalogIcon name="FolderArchive" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("lucide-folder-archive");
  });
});

describe("File & Archive Tools dropzone", () => {
  const file = (name: string, size = 10) => new File([new Uint8Array(size).fill(1)], name);
  const drop = (zone: HTMLElement, files: File[]) => fireEvent.drop(zone, { dataTransfer: { files } });

  it("accepts any file type for a wildcard tool and shows a friendly hint instead of '*'", () => {
    const onChange = vi.fn();
    render(<FileDropzone label="Files" accept={ANY} max={5} files={[]} onChange={onChange} maxFileMb={15} />);
    expect(screen.getByText(/any file type/)).toBeInTheDocument();
    expect(screen.queryByText(/\*/)).not.toBeInTheDocument();
    drop(screen.getByRole("button", { name: /choose files/i }), [file("archive.tar.gz"), file("notes.weird"), file("README")]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].map((f: File) => f.name)).toEqual(["archive.tar.gz", "notes.weird", "README"]);
  });

  it("still enforces the extension list for a specific tool", () => {
    const onChange = vi.fn();
    render(<FileDropzone label="ZIP file" accept={[".zip"]} max={1} files={[]} onChange={onChange} maxFileMb={15} />);
    drop(screen.getByRole("button", { name: /choose a file/i }), [file("a.exe")]);
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByRole("alert").textContent).toContain("a.exe");
  });

  it("still refuses empty files for a wildcard tool", () => {
    const onChange = vi.fn();
    render(<FileDropzone label="Files" accept={ANY} max={1} files={[]} onChange={onChange} maxFileMb={15} />);
    drop(screen.getByRole("button", { name: /choose a file/i }), [file("empty.bin", 0)]);
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByRole("alert").textContent).toContain("empty.bin");
  });
});

describe("File & Archive Tools results", () => {
  it("shows an archive inspection report with the entries in a real table", () => {
    const { container } = render(<KeyValueReport data={{
      safe: true, verdict: "OK", entries: 2,
      list: [{ name: "a.txt", size: 5, compressed: 7 }, { name: "<b>dir</b>/b.txt", size: 9, compressed: 11 }],
    }} {...reportStyleFor("zip-inspector")} />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["name", "size", "compressed"]);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("<b>dir</b>/b.txt")).toBeInTheDocument();
    expect(container.querySelector("table b")).toBeNull();
  });

  it("renders {columns, rows} database previews as a table too, and caps very long ones", () => {
    const rows = Array.from({ length: 250 }, (_, i) => [i, `row ${i}`]);
    render(<KeyValueReport data={{ preview: { columns: ["id", "label"], rows } }} {...reportStyleFor("sqlite-db-inspector")} />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(201);
    expect(screen.getByText(/Showing the first 200 of 250 rows/)).toBeInTheDocument();
  });

  it("keeps non-tabular JSON reports (plain facts) as before", () => {
    render(<KeyValueReport data={{ match: true, algorithm: "sha256" }} {...reportStyleFor("file-checksum-verifier")} />);
    expect(screen.getByText("Match")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
