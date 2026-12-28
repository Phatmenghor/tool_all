/* Registers workspace screens for all Cron tools: text-box tools use the editor/output layout, generators use the form layout. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/cron/groups";
import { registerToolScreen } from "../../registry";
import { CronEditorLayout, CronFormLayout, CronResultPane } from "./panels";
import { CRON_EDITOR_SLUGS } from "./slug-sets";

const GROUP_OPTIONS: Record<string, string[]> = {
  "cron-execution-calculators": ["timezone", "from", "to", "count"],
  "cron-time-zone-tools": ["fromZone", "toZone", "timezone", "zones"],
};

const TOOL_OPTIONS: Record<string, string[]> = {
  "crontab-editor": ["action", "match"],
  "cron-log-filter": ["user", "kind", "command", "from", "to"],
  "cron-log-search-tool": ["query", "regex"],
};

for (const slug of CLIENT_CATEGORY_SLUGS["cron-tools"]) {
  const editor = CRON_EDITOR_SLUGS.has(slug);
  registerToolScreen(slug, {
    layout: editor ? "editor-output" : "form-result",
    Layout: editor ? CronEditorLayout : CronFormLayout,
    panels: { output: CronResultPane },
    ...(editor && {
      inlineOptions: ["dialect", "target", "format", ...(GROUP_OPTIONS[GROUP_OF[slug]] ?? []), ...(TOOL_OPTIONS[slug] ?? [])],
    }),
    inputLanguage: /^kubernetes-cronjob-(editor|validator|analyzer|troubleshooting-tool)$/.test(slug) ? "yaml" : "text",
    outputLanguage: "text",
    live: false,
    regenerate: false,
  });
}
