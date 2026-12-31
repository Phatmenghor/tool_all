/* JSON family: editor on the left, result on the right, live as you type. */
import { registerCategoryScreen, registerToolScreen } from "../registry";

registerCategoryScreen("json-tools", { layout: "editor-output" });

// Keep the generated type name beside the source (like the other codegen tools); the declaration kind leads the options.
registerToolScreen("json-to-typescript", {
  inputLanguage: "json",
  outputLanguage: "typescript",
  inlineOptions: ["rootName"],
  basicOptions: ["kind", "export", "indent", "readonly"],
});
