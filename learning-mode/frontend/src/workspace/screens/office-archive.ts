/* Document & office tools (document-office-tools) and file & archive tools (file-archive-tools):
 * local sample files, relevant inline controls, readable inline text/JSON/table/HTML views, ZIP trees and slide galleries. */
import { createElement } from "react";
import { registerCategoryScreen, registerToolScreen } from "../registry";
import type { LayoutProps } from "../lib/types";
import { OfficeArchiveInput, OfficeArchiveOutput, type OfficeArchiveMode } from "./office-archive/panels";

const inputPanel = (props: LayoutProps) => createElement(OfficeArchiveInput, props);

const outputPanel = (mode: OfficeArchiveMode) => {
  const Panel = (props: LayoutProps) => createElement(OfficeArchiveOutput, { ...props, mode });
  Panel.displayName = `OfficeArchiveOutput(${mode})`;
  return Panel;
};

registerCategoryScreen("document-office-tools", {
  layout: "file-batch",
  regenerate: false,
  panels: { input: inputPanel, output: outputPanel("default") },
});
registerCategoryScreen("file-archive-tools", {
  layout: "file-batch",
  regenerate: false,
  panels: { input: inputPanel, output: outputPanel("default") },
});

// ----------------------------------------------------------------------------------------------- document-office-tools (8)
registerToolScreen("word-to-txt", {
  inlineOptions: ["includeTables", "blankLines"],
  outputLanguage: "text",
});
registerToolScreen("word-to-html", {
  inlineOptions: ["fullPage", "images"],
  outputLanguage: "html",
  panels: { input: inputPanel, output: outputPanel("html-preview") },
});
registerToolScreen("word-to-markdown", {
  inlineOptions: ["images"],
  outputLanguage: "markdown",
});
registerToolScreen("merge-word-documents", {
  inlineOptions: ["pageBreak"],
  basicOptions: ["font", "fontSize"],
});
registerToolScreen("merge-excel-workbooks", {
  inlineOptions: ["mode", "header", "addSource"],
});
registerToolScreen("split-excel-sheets", {
  inlineOptions: ["format"],
  panels: { input: inputPanel, output: outputPanel("tree-output") },
});
registerToolScreen("remove-office-metadata", {
  inlineOptions: ["keepTitle", "anonymizeReviewers"],
  panels: { input: inputPanel, output: outputPanel("tree-output") },
});
registerToolScreen("powerpoint-to-images", {
  inlineOptions: ["format", "dpi", "firstSlide", "lastSlide"],
  panels: { input: inputPanel, output: outputPanel("tree-output") },
});

// ----------------------------------------------------------------------------------------------- file-archive-tools (7)
registerToolScreen("create-zip-archive", {
  inlineOptions: ["archiveName", "level"],
  panels: { input: inputPanel, output: outputPanel("tree-output") },
});
registerToolScreen("extract-zip-archive", {
  inlineOptions: ["entry"],
  basicOptions: ["skipJunk"],
  panels: { input: inputPanel, output: outputPanel("tree-input") },
});
registerToolScreen("zip-inspector", {
  basicOptions: ["showEntries"],
  outputLanguage: "json",
  panels: { input: inputPanel, output: outputPanel("tree-input") },
});
registerToolScreen("csv-to-excel", {
  inlineOptions: ["sheetName", "header", "numbers"],
  basicOptions: ["delimiter", "encoding", "freeze"],
});
registerToolScreen("excel-to-csv", {
  inlineOptions: ["allSheets", "sheet", "delimiter"],
  basicOptions: ["lineEnding", "quoteAll", "protect", "bom"],
  outputLanguage: "csv",
});
registerToolScreen("file-hash-generator", {
  inlineOptions: ["algorithm", "uppercase"],
  outputLanguage: "text",
});
registerToolScreen("file-checksum-verifier", {
  panelOptions: ["expected"],
  inlineOptions: ["algorithm"],
  outputLanguage: "json",
});
