/* Document & office tools (document-office-tools) and file & archive tools (file-archive-tools): the usual file workspace plus
 * a size line, a ZIP tree where a ZIP is the point, a slide gallery and an HTML page preview. */
import { createElement } from "react";
import { registerCatalogScreen, registerToolScreen } from "../registry";
import { FileToolsOutput, type FileToolsMode } from "../panels/file-tools-output";
import type { LayoutProps } from "../lib/types";

const output = (mode: FileToolsMode) => (props: LayoutProps) => createElement(FileToolsOutput, { ...props, mode });

registerCatalogScreen("document-office-tools", { layout: "file-batch", panels: { output: output("default") } });
registerCatalogScreen("file-archive-tools", { layout: "file-batch", panels: { output: output("default") } });

registerToolScreen("zip-inspector", { panels: { output: output("tree-input") } });
registerToolScreen("extract-zip-archive", { panels: { output: output("tree-input") } });
registerToolScreen("create-zip-archive", { panels: { output: output("tree-output") } });
registerToolScreen("split-excel-sheets", { panels: { output: output("tree-output") } });
registerToolScreen("powerpoint-to-images", { panels: { output: output("tree-output") } });
registerToolScreen("remove-office-metadata", { panels: { output: output("tree-output") } });
registerToolScreen("word-to-html", { panels: { output: output("html-preview") } });
