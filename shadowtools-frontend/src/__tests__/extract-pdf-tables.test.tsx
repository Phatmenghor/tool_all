import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { ExtractPdfTablesTool } from "@/components/tools/custom/extract-pdf-tables-tool";
import { TableResultEditor } from "@/components/tools/table-result-editor";
import {
  DEFAULT_EXTRACT_TABLES_OPTIONS,
  buildExtractedTablesZip,
  extractPdfTablesTool,
  extractTablesFromPdf,
  parseCsvToRows,
  parsePageRange,
  tableToCsv,
  tableToMarkdown,
  tableToTsv,
} from "@/tools/engines/extract-pdf-tables";
import { getCustomToolUi } from "@/tools/ui-registry";
import type { ToolDetail } from "@/types/catalog";

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const SAMPLE_PDF_PATH = path.resolve(__dirname, "../../../sample-pdf-tables-test.pdf");

function loadRealSamplePdf(name = "sample-pdf-tables-test.pdf"): File {
  const bytes = fs.readFileSync(SAMPLE_PDF_PATH);
  return new File([bytes], name, { type: "application/pdf" });
}

const dummyDetail: ToolDetail = {
  tool: {
    id: "t-extract-tables",
    code: "pdf_ext_extract_pdf_tables",
    name: "Extract PDF Tables",
    slug: "extract-pdf-tables",
    categorySlug: "pdf-tools",
    categoryName: "PDF Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
    engineCode: "extract-pdf-tables",
  },
  definition: {
    files: { label: "PDF files", accept: [".pdf"], min: 1, max: 100 },
    options: [],
    output: "csv|json|zip",
  },
  canonicalUrl: "",
  version: "1.0.0",
  related: [],
};

describe("extract-pdf-tables client engine", () => {
  it("parses page ranges and serializes CSV, TSV, and Markdown accurately", () => {
    expect(parsePageRange("", 4)).toEqual([1, 2, 3, 4]);
    expect(parsePageRange("3, 1-2, 99", 4)).toEqual([1, 2, 3]);

    const rows = [
      ["Item", "Price"],
      ["Cloud, Pro", "$49.00"],
    ];
    const csv = tableToCsv(rows);
    expect(csv).toBe('Item,Price\r\n"Cloud, Pro",$49.00');
    expect(parseCsvToRows(csv)).toEqual(rows);
    expect(tableToTsv(rows)).toBe("Item\tPrice\nCloud, Pro\t$49.00");
    expect(tableToMarkdown(rows)).toContain("| Cloud, Pro | $49.00 |");
  });

  it("extracts all 3 tables accurately from the real sample PDF and filters pages with progress", async () => {
    const file = loadRealSamplePdf();
    const seenPct: number[] = [];
    const res = await extractTablesFromPdf(
      file,
      DEFAULT_EXTRACT_TABLES_OPTIONS,
      undefined,
      (pct) => seenPct.push(pct),
    );

    expect(seenPct[0]).toBe(1);
    expect(seenPct[seenPct.length - 1]).toBe(100);
    expect(res.pageCount).toBe(2);
    expect(res.tables).toHaveLength(3);

    expect(res.tables[0].rows).toHaveLength(5);
    expect(res.tables[0].rows[0]).toEqual(["Item", "Category", "Qty", "Unit Price", "Total"]);
    expect(res.tables[0].rows[1]).toEqual(["Cloud Storage Pro", "SaaS", "2", "$49.00", "$98.00"]);

    expect(res.tables[1].rows).toHaveLength(4);
    expect(res.tables[1].rows[3]).toEqual(["Grand Total", "$388.30"]);

    expect(res.tables[2].page).toBe(2);
    expect(res.tables[2].rows[1]).toEqual(["Engineering", "18", "$240,000", "$231,500", "+$8,500"]);

    const page2Only = await extractTablesFromPdf(file, { ...DEFAULT_EXTRACT_TABLES_OPTIONS, pages: "2" });
    expect(page2Only.tables).toHaveLength(1);
    expect(page2Only.tables[0].page).toBe(2);
  });

  it("runs extractPdfTablesTool and packages multi-PDF results into CSV+JSON ZIP with progress", async () => {
    const f1 = loadRealSamplePdf("invoice-a.pdf");
    const singleOut = await extractPdfTablesTool.run({ text: "", options: {}, files: [f1] });
    expect(singleOut.text).toContain("Cloud Storage Pro");

    const r1 = await extractTablesFromPdf(f1);
    const r2 = await extractTablesFromPdf(loadRealSamplePdf("invoice-b.pdf"));
    const zipPct: number[] = [];
    const zipBlob = await buildExtractedTablesZip(
      [
        { id: "1", ...r1 },
        { id: "2", ...r2 },
      ],
      "both",
      (p) => zipPct.push(p),
    );
    expect(zipPct[0]).toBe(1);
    expect(zipPct[zipPct.length - 1]).toBe(100);

    const zip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    const names = Object.keys(zip.files);
    expect(names).toContain("invoice-a/invoice-a_tables.json");
    expect(names).toContain("invoice-a/invoice-a_p1_table1.csv");
    expect(names).toContain("invoice-b/invoice-b_p2_table1.csv");
  });
});

describe("Reusable TableResultEditor", () => {
  it("supports inline cell edit, +Row, +Column, JSON/CSV switching, Copy, and Fullscreen modal", async () => {
    let latest = [
      {
        id: "t1",
        page: 1,
        table: 1,
        rows: [
          ["Item", "Qty"],
          ["Book", "2"],
        ],
      },
    ];
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const onChange = vi.fn((next) => {
      latest = next;
    });

    const { rerender } = render(
      <TableResultEditor tables={latest} onChangeTables={onChange} fileName="sample.pdf" />,
    );

    const cellInput = screen.getByLabelText("Row 2 Column 2") as HTMLInputElement;
    fireEvent.change(cellInput, { target: { value: "9" } });
    expect(latest[0].rows[1][1]).toBe("9");

    rerender(<TableResultEditor tables={latest} onChangeTables={onChange} fileName="sample.pdf" />);
    fireEvent.click(screen.getByRole("button", { name: "Row" }));
    expect(latest[0].rows).toHaveLength(3);

    rerender(<TableResultEditor tables={latest} onChangeTables={onChange} fileName="sample.pdf" />);
    fireEvent.click(screen.getByRole("button", { name: "Column" }));
    expect(latest[0].rows[0]).toHaveLength(3);

    rerender(<TableResultEditor tables={latest} onChangeTables={onChange} fileName="sample.pdf" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    // copies in the tool's format (CSV by default), no format menu
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Book,9")));
    expect(screen.queryByRole("combobox", { name: "Copy format" })).not.toBeInTheDocument();

    // only the tool's own raw view next to Table
    expect(screen.queryByRole("button", { name: "JSON" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "CSV" }));
    expect(screen.getByLabelText("CSV table editor")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("table-editor-fullscreen-btn"));
    const dialog = await waitFor(() => screen.getByRole("dialog"));
    expect(dialog).toHaveTextContent("Fullscreen table editor");
    // Toggle desktop fullscreen state inside shared PreviewModal
    const exitFullscreenBtn = screen.getByRole("button", { name: "Exit fullscreen" });
    fireEvent.click(exitFullscreenBtn);
    expect(screen.getByRole("button", { name: "Fullscreen" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fullscreen" }));
    expect(screen.getByRole("button", { name: "Exit fullscreen" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("TableResultEditor: one format per tool", () => {
  it("a JSON tool shows Table + JSON, copies JSON and has a single Download button", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const onDownload = vi.fn();
    render(
      <TableResultEditor
        tables={[{ id: "t1", page: 1, table: 1, rows: [["Item", "Qty"], ["Book", "2"]] }]}
        onChangeTables={() => {}}
        format="json"
        download={{ label: "Download JSON", onDownload }}
      />,
    );
    expect(screen.getByRole("button", { name: "JSON" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "CSV" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"Book"')));
    fireEvent.click(screen.getByTestId("table-editor-download"));
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("combobox", { name: "Download format" })).not.toBeInTheDocument();
  });
});

describe("ExtractPdfTablesTool UI component", () => {
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn> | null = null;

  beforeAll(() => {
    if (typeof URL.createObjectURL === "function") {
      createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:tables-test");
    } else {
      URL.createObjectURL = vi.fn(() => "blob:tables-test");
    }
    if (typeof URL.revokeObjectURL === "function") {
      revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    } else {
      URL.revokeObjectURL = vi.fn();
    }
  });

  afterAll(() => {
    createObjectUrlSpy?.mockRestore();
    revokeObjectUrlSpy?.mockRestore();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers ExtractPdfTablesTool in the hybrid UI registry", () => {
    expect(getCustomToolUi("extract-pdf-tables")).toBeTruthy();
  });

  it("supports multi-PDF upload, click-to-preview modal, table extraction, interactive editing, and batch ZIP download", async () => {
    const { container } = render(<ExtractPdfTablesTool detail={dummyDetail} />);
    expect(container.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);

    const f1 = loadRealSamplePdf("q1-report.pdf");
    const f2 = loadRealSamplePdf("q2-report.pdf");
    Object.defineProperty(f2, "size", { value: 250 * 1024 * 1024 });

    fireEvent.change(screen.getByTestId("extract-tables-file-input"), { target: { files: [f1, f2] } });

    await waitFor(() => expect(screen.getByText("q1-report.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("q2-report.pdf")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: /Extract from 2 PDFs/ })).toBeEnabled());

    // Zero automatic iframes before Preview click
    expect(container.querySelector("iframe")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("extract-tables-preview-btn"));
    const dialog = await waitFor(() => screen.getByRole("dialog"));
    expect(dialog.querySelector("iframe")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fullscreen" }));
    expect(screen.getByRole("button", { name: "Exit fullscreen" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(screen.getByTestId("extract-tables-submit-btn"));

    const resultsBox = await waitFor(() => screen.getByTestId("extract-tables-results"));
    expect(resultsBox).toHaveTextContent("Extracted 6 tables");
    expect(screen.getByDisplayValue("Cloud Storage Pro")).toBeInTheDocument();

    // One Copy and one Download button: no format menus
    expect(screen.queryByRole("combobox", { name: "Download format" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Copy format" })).not.toBeInTheDocument();
    vi.clearAllMocks();
    fireEvent.click(screen.getByTestId("table-editor-download"));
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(1), { timeout: 10000 });

    // Switch to second PDF results tab
    fireEvent.click(screen.getByRole("tab", { name: /q2-report\.pdf/ }));
    expect(screen.getByDisplayValue("Cloud Storage Pro")).toBeInTheDocument();
  }, 20_000);
});
