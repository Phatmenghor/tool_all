/* JSON family: editor on the left, result on the right, live as you type. */
import { registerCatalogScreen, registerToolScreen } from "../registry";

registerCatalogScreen("json-tools", { layout: "editor-output" });

// Pilot: the most used options first, the rest under "More options".
registerToolScreen("json-to-typescript", {
  inputLanguage: "json",
  outputLanguage: "typescript",
  basicOptions: ["kind", "export", "indent", "readonly"],
});
