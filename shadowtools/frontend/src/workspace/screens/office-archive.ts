/* Document & office tools (document-office-tools) and file & archive tools (file-archive-tools): the usual file workspace plus
 * a size line, a ZIP tree where a ZIP is the point, a slide gallery and an HTML page preview. */
import { createElement } from "react";
import { registerCategoryScreen, registerToolScreen } from "../registry";
import { FileToolsOutput, type FileToolsMode } from "../panels/file-tools-output";
import { FileChecksumInput } from "../panels/file-checksum-input";
import type { LayoutProps } from "../lib/types";

const output = (mode: FileToolsMode) => {
  const Panel = (props: LayoutProps) => createElement(FileToolsOutput, { ...props, mode });
  Panel.displayName = `FileToolsOutput(${mode})`;
  return Panel;
};

registerCategoryScreen("document-office-tools", { layout: "file-batch", panels: { output: output("default") } });
registerCategoryScreen("file-archive-tools", { layout: "file-batch", panels: { output: output("default") } });

registerToolScreen("zip-inspector", { panels: { output: output("tree-input") } });
registerToolScreen("extract-zip-archive", { panels: { output: output("tree-input") } });
registerToolScreen("create-zip-archive", { panels: { output: output("tree-output") } });
registerToolScreen("split-excel-sheets", { panels: { output: output("tree-output") } });
registerToolScreen("powerpoint-to-images", { panels: { output: output("tree-output") } });
registerToolScreen("remove-office-metadata", { panels: { output: output("tree-output") } });
registerToolScreen("word-to-html", { panels: { output: output("html-preview") } });

// The checksum you expect is a required long text: shown under the dropzone, not hidden in the Options popover.
registerToolScreen("file-checksum-verifier", {
  panelOptions: ["expected"],
  panels: { output: output("default"), input: (props: LayoutProps) => createElement(FileChecksumInput, props) },
});
