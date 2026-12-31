import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { OptionField, ToolDetail } from "@/features/categories";
import { saveBlobAs } from "@/lib/download";
import { TOOLS } from "@/tools/client/nginx";
import { newReport } from "@/tools/client/nginx/analyze/report-model";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import { ScanReportView } from "./analyze/report-view";
import { LogInput } from "./logs/log-input";
import "./index";

vi.mock("@/lib/download", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/download")>()),
  saveBlobAs: vi.fn(),
}));

it.each([
  ["nginx-location-block-generator", ["path", "match", "purpose", "target"]],
  ["nginx-docker-compose-nginx-generator", ["domain", "appName", "appImage", "appPort"]],
  ["nginx-upstream-block-generator", ["name", "servers", "method", "keepalive"]],
  ["nginx-upstream-failover-generator", ["domain", "primary", "backup", "lastResort"]],
  ["nginx-management-command-generator", ["manager", "name", "service", "reload"]],
] as const)("%s shows its primary controls in the form", (slug, wanted) => {
  const options = TOOLS.find((tool) => tool.slug === slug)!.options as OptionField[];
  const detail = { tool: { slug, categorySlug: "developer-tools" }, definition: { options } } as ToolDetail;
  const shape = inferShape(detail, { hideTextInput: true }, getToolScreen(slug));
  expect(shape.layout).toBe("form-result");
  expect(shape.formFields.map((field) => field.name)).toEqual(wanted);
  expect(shape.optionFields.length).toBeGreaterThan(0);
  expect(shape.live).toBe(false);
});

it("returns to the log picker after removing the active file", () => {
  const setFiles = vi.fn();
  const props = {
    shape: { inputs: [{ id: "field:input", kind: "field", field: { default: "sample log" } }], live: false },
    session: {
      files: [new File(["log"], "access.log")],
      inputText: () => "pasted log",
      setInputText: vi.fn(),
      setFiles,
    },
    runner: { running: false },
    onSample: null,
  } as unknown as LayoutProps;
  render(<LogInput {...props} />);
  expect(screen.getByRole("textbox", { name: "Pasted log lines" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Remove the file" }));
  expect(setFiles).toHaveBeenCalledWith([]);
  expect(screen.getByRole("button", { name: "Open log file" })).toHaveFocus();
});

it("exports the report table when there are no findings", async () => {
  const report = newReport("Request traffic", "input");
  report.tables.push({
    title: "Requests per minute",
    columns: ["Minute", "Requests"],
    rows: [
      ["03:15", 2],
      ["03:16", 0],
    ],
  });
  render(<ScanReportView report={report} slug="nginx-request-traffic-analyzer" />);
  fireEvent.click(screen.getByRole("button", { name: "CSV" }));
  expect(saveBlobAs).toHaveBeenCalledWith(expect.any(Blob), "nginx-request-traffic-analyzer.csv");
  const blob = vi.mocked(saveBlobAs).mock.calls.at(-1)![0];
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
  expect(content).toBe("Minute,Requests\n03:15,2\n03:16,0\n");
});
