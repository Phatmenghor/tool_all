/* Registers workspace screens for all URL tools: text-box tools use the editor/output layout, generators and checkers use the form layout. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/url/groups";
import { registerToolScreen } from "../../registry";
import { URL_EDITOR_SLUGS } from "./slug-sets";

for (const slug of CLIENT_CATEGORY_SLUGS["url-tools"]) {
  registerToolScreen(slug, {
    layout: URL_EDITOR_SLUGS.has(slug) ? "editor-output" : "form-result",
    inputLanguage: "text",
    outputLanguage: GROUP_OF[slug] === "programming-integration" ? "code" : "text",
    live: false,
  });
}
