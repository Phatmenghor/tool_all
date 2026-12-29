// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import ExcelJS from "exceljs";
import { expect, it, vi } from "vitest";
import { saveBlobAs } from "@/lib/download";
import { axiosClientWithAuth } from "@/utils/axios";
import { downloadTestingExport } from "../testing-export";
import { TESTING_DEFAULT_FILTERS } from "../testing-filters";
import { useTestingTools } from "../use-testing-tools";

vi.mock("@/lib/download", () => ({ saveBlobAs: vi.fn() }));
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post: vi.fn() } }));
vi.mock("@/redux/store", () => ({ useAppDispatch: () => vi.fn() }));
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({}) }));
vi.mock("@/context/i18n-provider", () => ({ useOptionalI18n: () => ({ t: String }) }));
vi.mock("../../store/slice/tooladmin-slices", () => ({ toolsActions: {}, patchToolRow: vi.fn() }));

// ToolTestingServiceImpl.exportCsv and TestChecklist.KEYS, in wire order.
const header = [
  ..."Tool ID|Slug|Name|Category|Subcategory|Group|Strategy|Tool status|Automated status|Manual status|Overall status|Retest required|Retest reason|Last tested|Tested by|Issue type|Severity|Priority|Expected|Actual|Remarks|Suggestions|Tool version|Git commit|Automated source|Automated note|Automated tested at".split(
    "|",
  ),
  ..."fn.load fn.defaults fn.valid fn.invalid fn.empty fn.output fn.sample fn.copy fn.paste fn.clear fn.reset fn.upload fn.download fn.import fn.export fn.errors ui.appearance ui.fonts ui.readability ui.colors ui.icons ui.buttons ui.borders ui.spacing ui.panels ui.responsive ui.overflow theme.light theme.dark lang.en lang.km device.desktop device.laptop device.tablet device.mobile perf.load perf.process perf.large perf.repeat".split(
    " ",
  ),
];
const values = header.map((key, i) => (i === 2 ? 'ខ្មែរ, "សាកល្បង"\r\nបន្ទាត់' : "value-" + key));
const threats = ["=1+1", "+2", "-3", "@SUM(A1)", "  =4", "\t=5", "\r=6"];
const guarded = threats.map((value) => "'" + value);
values.splice(18, guarded.length, ...guarded);
const csv = [header, values].map((row) => row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(",")).join("\r\n") + "\r\n";

async function bytes(filename: string) {
  const [blob, name] = vi.mocked(saveBlobAs).mock.calls.at(-1)!;
  expect(name).toBe(filename);
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

it.each(["", "\uFEFF"])("keeps server formula guards and exactly one UTF-8 BOM (prefix %j)", async (prefix) => {
  await downloadTestingExport(prefix + csv, "csv");
  expect(Array.from(new Uint8Array(await bytes("tool-testing.csv")))).toEqual(Array.from(new TextEncoder().encode("\uFEFF" + csv)));
});

it("round-trips every column and stores even unguarded formulas as literal strings", async () => {
  await downloadTestingExport(csv + threats.map((v) => '"' + v + '"').join(","), "xlsx");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await bytes("tool-testing.xlsx"));
  const sheet = book.getWorksheet("Tool testing")!;
  expect(sheet.columnCount).toBe(66);
  expect(sheet.rowCount).toBe(3);
  [header, values, threats].forEach((row, r) =>
    row.forEach((value, c) => {
      // XML 1.0 section 2.11 normalizes CRLF and standalone CR to LF on read.
      expect(sheet.getCell(r + 1, c + 1).value, header[c]).toBe(value.replace(/\r\n?/g, "\n"));
    }),
  );
});

it("separates filtered, selected and all requests across page changes", async () => {
  const post = vi.mocked(axiosClientWithAuth.post).mockImplementation(async (url) => ({
    data: url.endsWith("/stats") ? { data: { total: 2 } } : csv,
  }));
  vi.mocked(saveBlobAs).mockClear();
  const { result, rerender, unmount } = renderHook(
    (pageNo: number) =>
      useTestingTools({
        filters: {
          ...TESTING_DEFAULT_FILTERS,
          pageNo,
          pageSize: 15,
          search: "",
          categorySlug: "text",
          status: "ACTIVE",
          strategy: "ALL",
          quickFilter: "FAILED",
          hasRemarks: "NO",
        },
        search: " ខ្មែរ ",
        content: [],
        totalPages: 5,
        loading: false,
        reload: vi.fn(),
      }),
    { initialProps: 2 },
  );
  act(() => result.current.select(["a", "b"], true));
  rerender(3);
  act(() => {
    result.current.select(["b", "c"], true);
    result.current.select(["a"], false);
  });
  for (const scope of ["filtered", "selected", "all"] as const) {
    await act(() => result.current.onExport(scope, "csv"));
  }
  unmount();
  const bodies = [
    { pageNo: 1, pageSize: 15, search: "ខ្មែរ", categorySlug: "text", toolStatus: "ACTIVE", quickFilter: "FAILED", hasRemarks: false },
    { quickFilter: "ALL", toolIds: ["b", "c"] },
    { quickFilter: "ALL" },
  ];
  expect(post.mock.calls.filter(([url]) => url.endsWith("/export"))).toEqual(
    bodies.map((body) => ["/api/v1/admin/tool-testing/export", body, { responseType: "text" }]),
  );
  // the statistics cover the same set as the rows
  expect(post.mock.calls.filter(([url]) => url.endsWith("/stats")).map((call) => call[1])).toEqual(bodies);
  expect(saveBlobAs).toHaveBeenCalledTimes(3);
});
