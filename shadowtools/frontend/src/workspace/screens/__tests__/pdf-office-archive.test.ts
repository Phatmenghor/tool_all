import { describe, expect, it } from "vitest";
import "../index";
import { getToolScreen, usesWorkspace } from "../../registry";
import { PDF_SCREEN_SLUGS } from "../pdf";

const OFFICE = [
  "word-to-txt",
  "word-to-html",
  "word-to-markdown",
  "merge-word-documents",
  "merge-excel-workbooks",
  "split-excel-sheets",
  "powerpoint-to-images",
  "remove-office-metadata",
];
const ARCHIVE = [
  "create-zip-archive",
  "extract-zip-archive",
  "zip-inspector",
  "csv-to-excel",
  "excel-to-csv",
  "file-hash-generator",
  "file-checksum-verifier",
];

describe("PDF, office and archive screens", () => {
  it("every PDF tool resolves a file-batch screen", () => {
    expect(PDF_SCREEN_SLUGS).toHaveLength(22);
    for (const slug of PDF_SCREEN_SLUGS) {
      expect(getToolScreen(slug, "pdf-tools")?.layout, slug).toBe("file-batch");
      expect(usesWorkspace(slug, "pdf-tools")).toBe(true);
    }
  });
  it("every office and archive tool resolves a screen", () => {
    for (const slug of OFFICE) expect(getToolScreen(slug, "document-office-tools"), slug).toBeTruthy();
    for (const slug of ARCHIVE) expect(getToolScreen(slug, "file-archive-tools"), slug).toBeTruthy();
  });
});
