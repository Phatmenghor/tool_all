import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { ResultPanel } from "@/components/tools/result-panel";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { CategoryIcon } from "@/components/site/category-icon";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import type { JobResponse, PlanLimits, ToolDefinitionJson, ToolDetail } from "@/types/catalog";
import { devGroupOf } from "@/lib/dev-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { FILE_GROUPS, FILE_TOOL_SLUGS, fileExtraKey, fileGroupOf } from "@/lib/file-tools";
import { toolVisual } from "@/lib/tool-visual";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({ axiosClient: { get } }));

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

  it("shows the File & Archive category with its own icon", () => {
    const { container } = render(<CategoryIcon name="FolderArchive" />);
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

describe("File & Archive Tools in the workspace", () => {
  const LIMITS: PlanLimits = { maxFileMb: 15, maxPages: 50, batchEnabled: false, authenticated: false };
  const detail = (over: Partial<ToolDetail["definition"]> = {}): ToolDetail => ({
    tool: { id: "1", code: "file_001", name: "Create ZIP Archive", slug: "create-zip-archive", categorySlug: "file-archive-tools", categoryName: "File & Archive Tools", status: "READY", usable: true },
    definition: fileDef(over), canonicalUrl: "https://x.test/create-zip-archive", version: "1.0.0", related: [],
  });
  const renderTool = (d: ToolDetail) => {
    const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits: LIMITS, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
    return render(<Provider store={store}><ToolWorkspace detail={d} /></Provider>);
  };

  it("shows an upload area for any file type and asks for a file first", () => {
    renderTool(detail());
    expect(screen.getByText(/any file type/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /process file/i })).toBeDisabled();
    expect(screen.getByText(/Add a files to continue/i)).toBeInTheDocument();
  });
});

describe("File & Archive Tools results", () => {
  const job = (over: Partial<JobResponse> = {}): JobResponse => ({
    id: "j1", tool: "file-hash-generator", status: "COMPLETED", filename: "hashes.txt", contentType: "text/plain", sizeBytes: 90,
    downloadUrl: "/api/v1/public/jobs/j1/download?token=t", durationMs: 120, createdAt: "2026-12-04T00:00:00Z", ...over,
  });

  beforeEach(() => {
    get.mockReset();
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it("shows a hash list as text with Copy and Download", async () => {
    get.mockResolvedValue({ data: "ba7816bf  a.bin\n" });
    render(<ResultPanel result={job()} isJson={false} isText />);
    expect((await screen.findByTestId("text-result")).textContent).toBe("ba7816bf  a.bin\n");
    expect(screen.getByRole("link", { name: /download/i })).toHaveAttribute("download", "hashes.txt");
    fireEvent.click(screen.getByRole("button", { name: /copy/i }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith("ba7816bf  a.bin\n"));
  });

  it("offers a ZIP result of a text-declared tool as a download instead of dumping binary into the page", () => {
    render(<ResultPanel result={job({ tool: "excel-to-csv", filename: "book-csv.zip", contentType: "application/zip", sizeBytes: 2048, metaJson: JSON.stringify({ sheets: 2 }) })} isJson={false} isText />);
    expect(get).not.toHaveBeenCalled();
    expect(screen.queryByTestId("text-result")).not.toBeInTheDocument();
    const dl = screen.getByRole("link", { name: /download/i });
    expect(dl).toHaveAttribute("download", "book-csv.zip");
    expect(screen.getByText("Sheets:")).toBeInTheDocument();
  });

  it("lists the files inside an archive result as plain text and labels the numbers", () => {
    const meta = { files: 3, folders: 1, bytes: 2048, sizeAfter: 1024, preview: ["docs/readme.txt", "<img src=x onerror=alert(1)>.txt"] };
    const { container } = render(<ResultPanel result={job({ tool: "extract-zip-archive", filename: "x.zip", metaJson: JSON.stringify(meta) })} isJson={false} isText={false} />);
    const list = screen.getByRole("list", { name: /files inside/i });
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["docs/readme.txt", "<img src=x onerror=alert(1)>.txt"]);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Folders:")).toBeInTheDocument();
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /download/i })).toHaveAttribute("download", "x.zip");
  });

  it("shows an archive inspection report with the entries in a real table", async () => {
    get.mockResolvedValue({
      data: {
        safe: true, verdict: "OK", entries: 2,
        list: [{ name: "a.txt", size: 5, compressed: 7 }, { name: "<b>dir</b>/b.txt", size: 9, compressed: 11 }],
      },
    });
    const { container } = render(<ResultPanel result={job({ tool: "zip-inspector", filename: "p-inspection.json", contentType: "application/json" })} isJson isText={false} />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["name", "size", "compressed"]);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("<b>dir</b>/b.txt")).toBeInTheDocument();
    expect(container.querySelector("table b")).toBeNull();
    expect(screen.getByRole("link", { name: /download/i })).toHaveAttribute("download", "p-inspection.json");
  });

  it("renders {columns, rows} database previews as a table too, and caps very long ones", async () => {
    const rows = Array.from({ length: 250 }, (_, i) => [i, `row ${i}`]);
    get.mockResolvedValue({ data: { preview: { columns: ["id", "label"], rows } } });
    render(<ResultPanel result={job({ tool: "sqlite-db-inspector", filename: "d-inspection.json", contentType: "application/json" })} isJson isText={false} />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(201);
    expect(screen.getByText(/Showing the first 200 of 250 rows/)).toBeInTheDocument();
  });

  it("keeps non-tabular JSON reports (plain facts) as before", async () => {
    get.mockResolvedValue({ data: { match: true, algorithm: "sha256" } });
    render(<ResultPanel result={job({ tool: "file-checksum-verifier", filename: "v.json", contentType: "application/json" })} isJson isText={false} />);
    expect(await screen.findByText("Match")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("never turns HTML or script results into DOM", async () => {
    get.mockResolvedValue({ data: '<script>window.__pwned = 1</script><img src=x onerror="window.__pwned=1">' });
    const { container } = render(<ResultPanel result={job({ tool: "base64-file-decoder", filename: "decoded.txt" })} isJson={false} isText />);
    expect((await screen.findByTestId("text-result")).textContent).toContain("<script>window.__pwned = 1</script>");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it("offers a binary result (gzip, merged file) as a download only", () => {
    render(<ResultPanel result={job({ tool: "gzip-compress-file", filename: "a.txt.gz", contentType: "application/gzip", sizeBytes: 300, metaJson: JSON.stringify({ sizeBefore: 1000, sizeAfter: 300, savedPercent: 70 }) })} isJson={false} isText={false} />);
    expect(screen.getByRole("link", { name: /download/i })).toHaveAttribute("download", "a.txt.gz");
    expect(screen.getByText("Saved (%):")).toBeInTheDocument();
  });
});
