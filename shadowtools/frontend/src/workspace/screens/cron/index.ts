/* Registers workspace screens for all Cron tools: text-box tools use the editor/output layout, generators use the form layout. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/cron/groups";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { CRON_EDITOR_SLUGS } from "./slug-sets";

const OUTPUT_LANG: Record<string, CodeLanguage> = {
  "cron-kubernetes-cronjob-tools": "yaml",
  "cron-database-scheduled-job-tools": "sql",
  "cron-linux-cron-command-generators": "code",
  "cron-scheduled-task-and-automation-generators": "code",
};

for (const slug of CLIENT_CATEGORY_SLUGS["cron-tools"]) {
  const group = GROUP_OF[slug] ?? "";
  registerToolScreen(slug, {
    layout: CRON_EDITOR_SLUGS.has(slug) ? "editor-output" : "form-result",
    inputLanguage: "text",
    outputLanguage: OUTPUT_LANG[group] ?? "text",
    live: false,
  });
}
