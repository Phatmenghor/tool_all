/* Registers workspace screens for all Git tools: text-box tools use the editor/output layout, generators use the form layout. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/git/groups";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { GIT_EDITOR_SLUGS } from "./slug-sets";

const OUTPUT_LANG: Record<string, CodeLanguage> = {
  "git-ci-cd-and-deployment-tools": "yaml",
  "git-hooks-and-automation": "code",
  "git-command-generators": "code",
};

for (const slug of CLIENT_CATEGORY_SLUGS["git-tools"]) {
  const group = GROUP_OF[slug] ?? "";
  registerToolScreen(slug, {
    layout: GIT_EDITOR_SLUGS.has(slug) ? "editor-output" : "form-result",
    inputLanguage: "text",
    outputLanguage: OUTPUT_LANG[group] ?? "text",
    live: false,
  });
}
