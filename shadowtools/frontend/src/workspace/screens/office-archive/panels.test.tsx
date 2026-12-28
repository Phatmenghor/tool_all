/* Tests for the Office & Archive workspace screens, samples, conditional options and readable result views. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import officeSpecs from "@/tools/client/specs/document-office-tools.json";
import archiveSpecs from "@/tools/client/specs/file-archive-tools.json";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { OptionField } from "@/features/categories";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "../office-archive";
import { OfficeArchiveInput, OfficeArchiveOutput, isOfficeOptionRelevant } from "./panels";
import { createOfficeArchiveSample, hasOfficeArchiveSample } from "./samples";

let currentLocale: "en" | "kh" = "en";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/context/i18n-provider", () => ({
  useOptionalI18n: () => ({
    locale: currentLocale,
    t: (key: string) => key,
  }),
}));

vi.mock("../../viewers/archive-tree", () => ({
  ArchiveTree: ({ name }: { name: string }) => <div data-testid="mock-archive-tree">{name}</div>,
}));

vi.mock("@/components/tools/archive-gallery", () => ({
  ArchiveGallery: () => <div data-testid="mock-archive-gallery" />,
}));

vi.mock("../../panels/batch-results", () => ({
  BatchResults: ({ output }: { output: { file?: { name: string } } }) => (
    <div data-testid="mock-batch-results">{output.file?.name ?? "batch"}</div>
  ),
}));

const SPEC_MAP = new Map<string, OptionField[]>([
  ...officeSpecs.map((s) => [s.slug, s.definition.options as unknown as OptionField[]] as const),
  ...archiveSpecs.map((s) => [s.slug, s.definition.options as unknown as OptionField[]] as const),
]);

function detailFor(slug: string, categorySlug: string) {
  const options = SPEC_MAP.get(slug) ?? [];
  return {
    tool: { slug, name: slug, categorySlug, subcategorySlug: categorySlug },
    definition: { options, files: { label: "File", accept: ["*/*"], min: 1, max: 10 } },
  } as unknown as LayoutProps["detail"];
}

function makeLayoutProps(
  slug: string,
  categorySlug: string,
  overrides?: {
    files?: File[];
    values?: Record<string, string | number | boolean | undefined>;
    output?: LayoutProps["runner"]["output"];
    error?: string | null;
  },
): LayoutProps {
  const detail = detailFor(slug, categorySlug);
  const reg = getToolScreen(slug, categorySlug);
  const shape = inferShape(detail, { hideTextInput: true }, reg);
  return {
    detail,
    engine: { engineCode: slug, hideTextInput: true, run: vi.fn() },
    shape,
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
    screen: reg,
    previewMode: false,
  };
}

describe("Office & Archive workspace screens", () => {
  beforeEach(() => {
    currentLocale = "en";
  });

  it("registers all 15 Office and Archive tools with valid option overrides and full reachability", () => {
    const families = [
      ["document-office-tools", CLIENT_CATEGORY_SLUGS["document-office-tools"]],
      ["file-archive-tools", CLIENT_CATEGORY_SLUGS["file-archive-tools"]],
    ] as const;

    for (const [category, slugs] of families) {
      for (const slug of slugs) {
        const reg = getToolScreen(slug, category);
        expect(reg, slug).toBeDefined();
        expect(reg?.layout, slug).toBe("file-batch");
        expect(reg?.regenerate, slug).toBe(false);

        const fields = SPEC_MAP.get(slug) ?? [];
        const names = new Set(fields.map((f) => f.name));
        for (const opt of [...(reg?.inlineOptions ?? []), ...(reg?.basicOptions ?? []), ...(reg?.panelOptions ?? [])]) {
          expect(names.has(opt), `${slug} option ${opt}`).toBe(true);
        }

        const shape = inferShape(detailFor(slug, category), { hideTextInput: true }, reg);
        const reachable = new Set([
          ...(reg?.panelOptions ?? []),
          ...shape.inlineFields.map((f) => f.name),
          ...shape.optionFields.map((f) => f.name),
        ]);
        expect([...reachable].sort(), slug).toEqual([...names].sort());
      }
    }
  });

  it("filters conditional inline options for merge-excel-workbooks and excel-to-csv", () => {
    const mergeFields = SPEC_MAP.get("merge-excel-workbooks")!;
    const stackOnly = mergeFields.filter((f) => isOfficeOptionRelevant("merge-excel-workbooks", f, { mode: "sheets" }));
    expect(stackOnly.map((f) => f.name)).toEqual(["mode"]);

    const stackAll = mergeFields.filter((f) => isOfficeOptionRelevant("merge-excel-workbooks", f, { mode: "stack" }));
    expect(stackAll.map((f) => f.name)).toEqual(["mode", "header", "addSource"]);

    const excelFields = SPEC_MAP.get("excel-to-csv")!;
    const single = excelFields.filter((f) => isOfficeOptionRelevant("excel-to-csv", f, { allSheets: false }));
    expect(single.some((f) => f.name === "sheet")).toBe(true);
    const all = excelFields.filter((f) => isOfficeOptionRelevant("excel-to-csv", f, { allSheets: true }));
    expect(all.some((f) => f.name === "sheet")).toBe(false);
  });

  it("offers local samples for all supported tools, omits powerpoint-to-images, and loads checksum verifier sample", async () => {
    expect(hasOfficeArchiveSample("powerpoint-to-images")).toBe(false);
    expect(hasOfficeArchiveSample("word-to-txt")).toBe(true);
    expect(hasOfficeArchiveSample("file-checksum-verifier")).toBe(true);

    const sample = await createOfficeArchiveSample("file-checksum-verifier");
    expect(sample?.files).toHaveLength(1);
    expect(String(sample?.options?.expected)).toMatch(/^[0-9a-f]{64}  hello\.txt$/);

    const props = makeLayoutProps("file-checksum-verifier", "file-archive-tools");
    render(<OfficeArchiveInput {...props} />);
    fireEvent.click(screen.getByTestId("oa-try-sample"));
    await waitFor(() => expect(props.session.setFiles).toHaveBeenCalledTimes(1));
    expect(props.session.setValues).toHaveBeenCalledWith(expect.objectContaining({ algorithm: "auto" }));
  });

  it("renders readable Match and No-Match summaries for file-checksum-verifier in EN and KH", () => {
    const report = {
      match: true,
      verdict: "MATCH: this file is exactly the one the SHA-256 checksum was made from.",
      algorithm: "SHA-256",
      expected: "a".repeat(64),
      actual: "a".repeat(64),
      file: "hello.txt",
      sizeBytes: 24,
    };
    const props = makeLayoutProps("file-checksum-verifier", "file-archive-tools", {
      output: {
        text: JSON.stringify(report, null, 2),
        file: { name: "checksum-result.json", content: JSON.stringify(report), mime: "application/json" },
      },
    });

    const { rerender } = render(<OfficeArchiveOutput {...props} mode="default" />);
    expect(screen.getByTestId("checksum-summary")).toHaveTextContent("Checksum matches");
    expect(screen.queryByTestId("mock-batch-results")).toBeNull();

    currentLocale = "kh";
    const mismatch = { ...report, match: false };
    const khProps = makeLayoutProps("file-checksum-verifier", "file-archive-tools", {
      output: {
        text: JSON.stringify(mismatch, null, 2),
        file: { name: "checksum-result.json", content: JSON.stringify(mismatch), mime: "application/json" },
      },
    });
    rerender(<OfficeArchiveOutput {...khProps} mode="default" />);
    expect(screen.getByTestId("checksum-summary")).toHaveTextContent("លេខផ្ទៀងផ្ទាត់មិនត្រូវគ្នា");
  });

  it("renders inline text instead of a generic file icon for word-to-txt and file-hash-generator", () => {
    const hashProps = makeLayoutProps("file-hash-generator", "file-archive-tools", {
      output: {
        text: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  abc.txt\n",
        file: { name: "hashes.txt", content: "ba7816bf...", mime: "text/plain" },
      },
    });
    const { rerender } = render(<OfficeArchiveOutput {...hashProps} mode="default" />);
    expect(screen.queryByTestId("mock-batch-results")).toBeNull();
    expect(screen.getByTestId("result-code")).toHaveTextContent("ba7816bf8f01cfea");

    const wordProps = makeLayoutProps("word-to-txt", "document-office-tools", {
      output: {
        text: "Quarterly Summary\n",
        file: { name: "sample.txt", content: "Quarterly Summary\n", mime: "text/plain" },
        meta: { paragraphs: 2, tables: 1, words: 12 },
      },
    });
    rerender(<OfficeArchiveOutput {...wordProps} mode="default" />);
    expect(screen.queryByTestId("mock-batch-results")).toBeNull();
    expect(screen.getByTestId("oa-meta-strip")).toHaveTextContent("12");
    expect(screen.getByTestId("result-code")).toHaveTextContent("Quarterly Summary");
  });

  it("renders Preview and HTML Source tabs for word-to-html and cleared banner for remove-office-metadata", () => {
    const htmlProps = makeLayoutProps("word-to-html", "document-office-tools", {
      output: {
        html: "<h1>Hello</h1>",
        file: { name: "doc.html", content: new Blob(["<h1>Hello</h1>"]), mime: "application/octet-stream" },
      },
    });
    const { rerender } = render(<OfficeArchiveOutput {...htmlProps} mode="html-preview" />);
    expect(screen.getByTestId("output-tab-preview")).toBeInTheDocument();
    expect(screen.getByTestId("output-tab-source")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("output-tab-source"));
    expect(screen.getByTestId("html-source-code")).toHaveTextContent("<h1>Hello</h1>");

    const metaProps = makeLayoutProps("remove-office-metadata", "document-office-tools", {
      output: {
        file: { name: "doc-clean.docx", content: new Blob(["ok"]), mime: "application/octet-stream" },
        json: { files: 1, cleared: "author, company, reviewer names" },
      },
    });
    rerender(<OfficeArchiveOutput {...metaProps} mode="tree-output" />);
    expect(screen.getByTestId("metadata-cleared-banner")).toHaveTextContent("author, company, reviewer names");
  });

  it("shows ZIP summary for zip-inspector and table/ZIP views for excel-to-csv", () => {
    const zipReport = {
      file: "bundle.zip",
      verdict: "Safe to extract",
      safe: true,
      entries: 3,
      files: 3,
      folders: 0,
      sizeBytes: 512,
      uncompressedBytes: 1024,
      uncompressedHuman: "1.00 KB",
      ratio: 2,
      passwordProtectedEntries: 0,
      comment: "",
      listed: 3,
      truncated: false,
      list: [],
    };
    const zipProps = makeLayoutProps("zip-inspector", "file-archive-tools", {
      files: [new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "bundle.zip", { type: "application/zip" })],
      output: {
        text: JSON.stringify(zipReport, null, 2),
        file: { name: "bundle-contents.json", content: JSON.stringify(zipReport), mime: "application/json" },
      },
    });
    const { rerender } = render(<OfficeArchiveOutput {...zipProps} mode="tree-input" />);
    expect(screen.getByTestId("output-tab-contents")).toBeInTheDocument();
    expect(screen.getByTestId("zip-inspector-summary")).toHaveTextContent("Safe to extract");

    const csvSingle = makeLayoutProps("excel-to-csv", "file-archive-tools", {
      values: { delimiter: "comma" },
      output: {
        text: "City,Total\nKampot,15\n",
        file: { name: "sales.csv", content: "City,Total\nKampot,15\n", mime: "text/csv" },
        meta: { rows: 2, sheet: "Q1" },
      },
    });
    rerender(<OfficeArchiveOutput {...csvSingle} mode="default" />);
    expect(screen.getByTestId("excel-csv-table")).toHaveTextContent("Kampot");

    const csvMulti = makeLayoutProps("excel-to-csv", "file-archive-tools", {
      values: { allSheets: true },
      output: {
        file: { name: "sales-sheets.zip", content: new Blob(["PK"]), mime: "application/zip" },
      },
    });
    rerender(<OfficeArchiveOutput {...csvMulti} mode="default" />);
    expect(screen.getByTestId("mock-archive-tree")).toHaveTextContent("sales-sheets.zip");
  });
});
