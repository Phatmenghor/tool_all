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
import { buildToolGuide } from "@/lib/tool-guide";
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

describe("File & Archive Tools guide copy", () => {
  for (const locale of ["en", "kh"] as const) {
    it(`writes a full, key-free guide with a tool-specific note for all 28 tools (${locale})`, () => {
      for (const slug of SLUGS) {
        const g = buildToolGuide({ tool: { name: `Tool ${slug}`, slug, strategy: "SERVER_PYTHON" }, definition: fileDef(), locale });
        const all = [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a]), g.privacy];
        expect(g.steps.length, slug).toBe(4);
        expect(g.limits.length, slug).toBe(5);       // tool note + 2 group notes + size + local
        expect(g.faqs.length, slug).toBe(5);         // tool question + 2 group questions + private + error
        expect(g.about, slug).toContain(`Tool ${slug}`);
        expect(g.inputFormats, slug).toEqual([]);    // "*" (any file) is not shown as a format pill
        expect(g.outputFormats, slug).toEqual([".ZIP"]);
        expect(g.clientSide, slug).toBe(false);
        for (const s of all) {
          expect(s, slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, slug).not.toContain("{{");
          expect(s, slug).not.toContain("*");
          expect(s.trim().length, slug).toBeGreaterThan(5);
        }
        if (locale === "kh") {
          for (const s of [g.steps[1], g.about, g.limits[0], g.faqs[0].q, g.faqs[0].a, g.privacy]) expect(s, slug).toMatch(KHMER);
        }
      }
    });
  }

  it("says 'any file' when a tool takes any file type", () => {
    const g = buildToolGuide({ tool: { name: "File Hash Generator", slug: "file-hash-generator", strategy: "SERVER_PYTHON" }, definition: fileDef({ output: "text" }), locale: "en" });
    expect(g.steps[0]).toMatch(/any file/);
    expect(g.steps[3]).toMatch(/Copy/);
    expect(g.outputFormats).toEqual([]);
  });

  it("lists real extensions for tools that need a specific type, including TAR.GZ", () => {
    const g = buildToolGuide({ tool: { name: "ZIP to TAR.GZ", slug: "zip-to-tar-gz", strategy: "SERVER_PYTHON" }, definition: fileDef({ files: { label: "ZIP file", accept: [".zip"], min: 1, max: 1 }, output: "tar.gz" }), locale: "en" });
    expect(g.inputFormats).toEqual([".ZIP"]);
    expect(g.outputFormats).toEqual([".TAR.GZ"]);
    expect(g.steps[0]).toMatch(/\.ZIP/);
  });

  it("paste-only tools (Base64 decoder) get a paste step instead of an upload step", () => {
    const g = buildToolGuide({
      tool: { name: "Base64 File Decoder", slug: "base64-file-decoder", strategy: "SERVER_PYTHON" },
      definition: fileDef({ files: null as never, options: [{ name: "input", label: "Base64 text or data URI", type: "textarea", required: true, rows: 8 }], output: "file" }),
      locale: "en",
    });
    expect(g.steps[0]).toMatch(/Paste or type/);
    expect(g.steps[0]).toContain("Base64 text or data URI");
  });

  it("adds tool-specific advice where it matters", () => {
    const g = (slug: string, locale: "en" | "kh" = "en") => buildToolGuide({ tool: { name: slug, slug, strategy: "SERVER_PYTHON" }, definition: fileDef(), locale });
    expect(g("extract-zip-archive").faqs[0].a).toMatch(/ZIP bombs/);
    expect(g("zip-inspector").faqs[0].a).toMatch(/not a virus scan/);
    expect(g("file-hash-generator").limits.join(" ")).toMatch(/MD5 and SHA-1/);
    expect(g("csv-to-excel").faqs[0].a).toMatch(/leading zeros/);
    expect(g("excel-to-csv").faqs[0].a).toMatch(/formula/);
    expect(g("sqlite-db-inspector").limits.join(" ")).toMatch(/read-only/);
    expect(g("sqlite-db-inspector", "kh").limits.join(" ")).toMatch(/១០០/);
    expect(g("file-encoding-converter").limits.join(" ")).toMatch(/Khmer/);
    expect(g("split-file-into-chunks").limits.join(" ")).toMatch(/200 pieces/);
  });

  it("leaves the PDF, Image, Developer and Text guides untouched", () => {
    const pdf = buildToolGuide({ tool: { name: "Merge PDF", slug: "merge-pdf", strategy: "SERVER_PYTHON" }, definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" }, locale: "en" });
    expect(pdf.limits.join(" ")).toMatch(/Password-protected/);
    expect(pdf.inputFormats).toEqual([".PDF"]);
    const dev = buildToolGuide({ tool: { name: "JWT Decoder", slug: "jwt-decoder", strategy: "SERVER_PYTHON" }, definition: fileDef({ files: null as never, output: "text" }), locale: "en" });
    expect(dev.limits.join(" ")).toMatch(/signature is NOT verified/);
    const text = buildToolGuide({ tool: { name: "Reverse", slug: "reverse-text", strategy: "SERVER_PYTHON" }, definition: fileDef({ files: null as never, output: "text" }), locale: "en" });
    expect(text.faqs.map((f) => f.q).join(" ")).toMatch(/Is my text stored or shared/);
  });
});

describe("backend file catalog", () => {
  const path = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/file-archive-tools.json");
  const run = existsSync(path) ? it : it.skip;
  type Entry = { slug: string; name: string; khName: string; shortDescription: string; khShortDesc: string; limitations: string; categoryCode: string; strategy: string; status: string; definition: ToolDefinitionJson };

  run("matches the frontend's 28 slugs and renders a guide for every real definition in both languages", () => {
    const catalog = JSON.parse(readFileSync(path, "utf8")) as Entry[];
    expect(catalog.map((c) => c.slug)).toEqual(SLUGS);
    for (const c of catalog) {
      expect(c.categoryCode).toBe("cat_file");
      expect(c.status).toBe("READY");
      expect(c.strategy).toBe("SERVER_PYTHON");
      expect(c.khName).toMatch(KHMER);
      expect(c.khShortDesc).toMatch(KHMER);
      expect(c.limitations.length).toBeGreaterThan(20);
      expect(c.definition.output, c.slug).toBeTruthy();
      if (c.slug === "base64-file-decoder") expect(c.definition.files, c.slug).toBeNull();
      else {
        expect(c.definition.files, c.slug).toBeTruthy();
        expect(c.definition.files!.accept.length, c.slug).toBeGreaterThan(0);
      }
      for (const f of c.definition.options) {
        expect(f.label.length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
        if (f.type === "select") expect((f.options ?? []).length, `${c.slug}.${f.name}`).toBeGreaterThan(1);
      }
      for (const locale of ["en", "kh"] as const) {
        const g = buildToolGuide({ tool: { name: c.name, slug: c.slug, strategy: "SERVER_PYTHON" }, definition: c.definition, locale });
        expect(g.steps.length, c.slug).toBeGreaterThanOrEqual(3);
        for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
          expect(s, c.slug).not.toMatch(/guide\.[a-z]/i);
          expect(s, c.slug).not.toContain("{{");
        }
      }
    }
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
    tool: { id: "1", code: "file_001", name: "Create ZIP Archive", slug: "create-zip-archive", categorySlug: "file-archive-tools", categoryName: "File & Archive Tools", status: "READY", usable: true, featured: false },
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
