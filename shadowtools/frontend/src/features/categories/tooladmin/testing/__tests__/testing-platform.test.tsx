import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { translator } from "@/i18n";
import { testingColumns } from "../testing-columns";
import { isWindowsClient, needsBackend, showWindowsRemark, WindowsTestingNotice } from "../testing-platform";
import { toToolRow, type TestingRow } from "../testing.model";

const WIN_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120";
const MAC_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120";

describe("isWindowsClient", () => {
  it("detects Windows from userAgentData, platform and userAgent", () => {
    expect(isWindowsClient({ userAgentData: { platform: "Windows" } })).toBe(true);
    expect(isWindowsClient({ platform: "Win32" })).toBe(true);
    expect(isWindowsClient({ userAgent: WIN_UA })).toBe(true);
  });
  it("is false on Mac, Linux, empty and missing navigators", () => {
    expect(isWindowsClient({ userAgentData: { platform: "macOS" }, userAgent: WIN_UA })).toBe(false);
    expect(isWindowsClient({ platform: "MacIntel", userAgent: MAC_UA })).toBe(false);
    expect(isWindowsClient({ platform: "Linux x86_64" })).toBe(false);
    expect(isWindowsClient({})).toBe(false);
    expect(isWindowsClient(null)).toBe(false);
  });
});

describe("needsBackend", () => {
  it("is false for client-side and empty strategies", () => {
    expect(needsBackend("SERVER_API")).toBe(true);
    expect(needsBackend("CLIENT_SIDE")).toBe(false);
    expect(needsBackend(undefined)).toBe(false);
  });
});

describe("banner", () => {
  it("shows on Windows in both languages and is empty otherwise", () => {
    for (const locale of ["en", "kh"] as const) {
      const text = translator(locale)("admin.testing.windows.notice");
      expect(text).not.toBe("admin.testing.windows.notice");
    }
    const { container, rerender } = render(<WindowsTestingNotice windows={false} />);
    expect(container.innerHTML).toBe("");
    rerender(<WindowsTestingNotice windows />);
    expect(screen.getByTestId("windows-testing-notice").textContent).toContain("Windows computer");
  });
});

const base: TestingRow = {
  toolId: "t1", slug: "a", name: "A", categoryName: "C", strategy: "SERVER_API", toolStatus: "TESTED",
  automatedStatus: "NOT_TESTED", manualStatus: "NOT_TESTED", overallStatus: "PENDING", retestRequired: false,
} as unknown as TestingRow;

function cell(row: TestingRow, windows?: boolean) {
  const { columns } = testingColumns({ t: translator("en"), selected: new Set(), onSelect: () => {}, windows });
  const { container } = render(<div>{columns[0].render!(toToolRow(row as never), 0)}</div>);
  return container.innerHTML;
}

describe("row remark", () => {
  it("rules", () => {
    expect(showWindowsRemark(base, true)).toBe(true);
    expect(showWindowsRemark({ ...base, automatedStatus: "PASSED" }, true)).toBe(false);
    expect(showWindowsRemark({ ...base, strategy: "CLIENT_SIDE" }, true)).toBe(false);
    expect(showWindowsRemark(base, false)).toBe(false);
  });
  it("is added only on Windows and non-Windows output is byte-identical", () => {
    const off = cell(base, false);
    expect(cell(base, undefined)).toBe(off);
    expect(off).not.toContain("windows-remark");
    document.body.innerHTML = "";
    const on = cell(base, true);
    expect(on).toContain("Not tested on Windows");
    document.body.innerHTML = "";
    expect(cell({ ...base, strategy: "CLIENT_SIDE" }, true)).toBe(off);
  });
});
