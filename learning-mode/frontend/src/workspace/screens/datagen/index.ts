/* Registers workspace screens and the synthetic-data notice for all Data Generators tools. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/datagen/groups";
import { registerToolScreen } from "../../registry";
import { dgInputNotice } from "./notices";
import { DG_EDITOR_SLUGS } from "./editor-slugs";

const NOTICE_GROUPS = new Set([
  "banking-and-financial-test-data-generators",
  "healthcare-test-data-generators",
  "personal-data-generators",
]);

for (const slug of CLIENT_CATEGORY_SLUGS["data-generators"]) {
  registerToolScreen(slug, {
    layout: DG_EDITOR_SLUGS.has(slug) ? "editor-output" : "form-result",
    inputLanguage: "text",
    outputLanguage: "text",
    live: false,
    ...(NOTICE_GROUPS.has(GROUP_OF[slug] ?? "") ? { panels: { inputNotice: dgInputNotice } } : {}),
  });
}
