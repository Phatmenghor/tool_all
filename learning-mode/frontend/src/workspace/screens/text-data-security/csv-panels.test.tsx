/* Tests for the CSV workspace panels: column letters, sample reset, conditional column picker, errors and ZIP preview. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import csvSpecs from "@/tools/client/specs/data-csv-tools.json";
import type { OptionField } from "@/features/categories";
import type { LayoutProps } from "../../lib/types";
import { CsvInput, CsvOutput, colLetter } from "./csv-panels";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("../../viewers/archive-tree", () => ({
  ArchiveTree: ({ name }: { name: string }) => <div data-testid="mock-archive-tree">{name}</div>,
}));

vi.mock("../../panels/batch-results", () => ({
  BatchResults: ({ output }: { output: { file?: { name: string } } }) => (
    <div data-testid="mock-batch-results">{output.file?.name ?? "batch"}</div>
  ),
}));

const SPEC_MAP = new Map<string, OptionField[]>(csvSpecs.map((s) => [s.slug, s.definition.options as unknown as OptionField[]]));

function makeProps(
  slug: string,
  overrides?: {
    files?: File[];
    values?: Record<string, string | number | boolean | undefined>;
    output?: LayoutProps["runner"]["output"];
    error?: string | null;
  },
): LayoutProps {
  const options = SPEC_MAP.get(slug) ?? [];
  return {
    detail: {
      tool: { slug, name: slug, categorySlug: "data-csv-tools", subcategorySlug: "data-csv-tools" },
      definition: { options, files: { label: "CSV file", accept: [".csv"], min: 1, max: 1 } },
    } as unknown as LayoutProps["detail"],
    engine: { engineCode: slug, hideTextInput: true, run: vi.fn() },
    shape: {
      layout: "file-batch",
      inputs: [],
      formFields: [],
      inlineFields: options.filter((f) =>
        ["mode", "rowsPerFile", "parts", "column", "action", "operator", "value", "valueTo"].includes(f.name),
      ),
      optionFields: [],
      basicNames: [],
      files: { label: "CSV file", accept: [".csv"], min: 1, max: 1 },
      live: false,
      regenerate: false,
      inputLanguage: "csv",
      outputLanguage: "csv",
    },
    session: {
      text: "",
      setText: vi.fn(),
      values: overrides?.values ?? {},
      setValues: vi.fn(),
      setValue: vi.fn(),
      files: overrides?.files ?? [],
      setFiles: vi.fn(),
      resetAll: vi.fn(),
      resetOptions: vi.fn(),
      changedCount: 0,
      inputText: () => "",
      setInputText: vi.fn(),
      buildShare: () => null,
    },
    runner: {
      output: overrides?.output ?? null,
      error: overrides?.error ?? null,
      running: false,
      progress: 0,
      detail: null,
      doneSec: null,
      stale: false,
      run: vi.fn(),
      cancel: vi.fn(),
      reason: null,
      tooLong: false,
    },
    examples: [],
    onSample: null,
    applyExample: vi.fn(),
    previewMode: false,
  };
}

describe("CSV workspace panels", () => {
  it("computes spreadsheet column letters past Z", () => {
    expect(colLetter(0)).toBe("A");
    expect(colLetter(25)).toBe("Z");
    expect(colLetter(26)).toBe("AA");
    expect(colLetter(27)).toBe("AB");
    expect(colLetter(51)).toBe("AZ");
    expect(colLetter(52)).toBe("BA");
  });

  it("resets prior dirty options to defaults when Try a sample is clicked", () => {
    const props = makeProps("filter-csv-rows", {
      values: { delimiter: "semicolon", column2: "old", operator: "gt" },
    });
    render(<CsvInput {...props} />);
    fireEvent.click(screen.getByTestId("csv-try-sample"));

    expect(props.session.setFiles).toHaveBeenCalledTimes(1);
    expect(props.session.setValues).toHaveBeenCalledWith(
      expect.objectContaining({
        delimiter: "auto",
        column: "city",
        operator: "equals",
        value: "Phnom Penh",
      }),
    );
    const passed = (props.session.setValues as ReturnType<typeof vi.fn>).mock.calls[0][0] as Record<string, unknown>;
    expect(passed.column2).toBeUndefined();
  });

  it("hides split-csv-file column picker when mode is rows and enables it when mode is column", async () => {
    const file = new File(["id,city\n1,Kampot\n"], "sample.csv", { type: "text/csv" });
    const rowsProps = makeProps("split-csv-file", { files: [file], values: { mode: "rows" } });
    const { rerender } = render(<CsvInput {...rowsProps} />);
    await waitFor(() => expect(screen.getByTestId("csv-preview")).toBeInTheDocument());
    expect(screen.getByTestId("csv-col-0")).toBeDisabled();

    const colProps = makeProps("split-csv-file", { files: [file], values: { mode: "column" } });
    rerender(<CsvInput {...colProps} />);
    await waitFor(() => expect(screen.getByTestId("csv-col-1")).not.toBeDisabled());
    fireEvent.click(screen.getByTestId("csv-col-1"));
    expect(colProps.session.setValues).toHaveBeenCalledWith(expect.objectContaining({ column: "city" }));
  });

  it("renders accessible AppAlert on error, derived rowsRemoved chips, semicolon table and ZIP tree on split", () => {
    const errProps = makeProps("filter-csv-rows", { error: "Column 'foo' not found." });
    const { rerender } = render(<CsvOutput {...errProps} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Column 'foo' not found.");

    const filteredProps = makeProps("filter-csv-rows", {
      values: { outDelimiter: "semicolon", header: true },
      output: {
        text: "name;city\nSok;Kampot\n",
        file: { name: "filtered.csv", content: "name;city\nSok;Kampot\n", mime: "text/csv" },
        meta: { rows: 1, columns: 2, rowsBefore: 5, rowsKept: 1 },
      },
    });
    rerender(<CsvOutput {...filteredProps} />);
    expect(screen.getByTestId("stat-rowsBefore")).toHaveTextContent("5");
    expect(screen.getByTestId("stat-rowsRemoved")).toHaveTextContent("4");
    expect(screen.getByTestId("csv-result-table")).toHaveTextContent("Kampot");

    const splitProps = makeProps("split-csv-file", {
      output: {
        file: { name: "sample-split.zip", content: new Blob(["PK"]), mime: "application/zip" },
        json: { files: 3, rows: 8 },
      },
    });
    rerender(<CsvOutput {...splitProps} />);
    expect(screen.getByTestId("output-tab-contents")).toBeInTheDocument();
    expect(screen.getByTestId("mock-archive-tree")).toHaveTextContent("sample-split.zip");
    expect(screen.getByTestId("stat-files")).toHaveTextContent("3");
  });
});
