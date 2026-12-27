/* Registers workspace screens for all Docker tools: text-box tools use the editor/output layout, generators use the form layout. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/docker/groups";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { DOCKER_EDITOR_SLUGS } from "./slug-sets";

const INPUT_LANG: Record<string, CodeLanguage> = {
  "dockerfile-tools": "code",
  "docker-compose-tools": "yaml",
};
const OUTPUT_LANG: Record<string, CodeLanguage> = {
  "docker-application-dockerfile-generators": "code",
  "docker-compose-stack-generators": "yaml",
};

for (const slug of CLIENT_CATEGORY_SLUGS["docker-tools"]) {
  const group = GROUP_OF[slug] ?? "";
  registerToolScreen(slug, {
    layout: DOCKER_EDITOR_SLUGS.has(slug) ? "editor-output" : "form-result",
    inputLanguage: INPUT_LANG[group] ?? "text",
    outputLanguage: OUTPUT_LANG[group] ?? "text",
    live: false,
  });
}
