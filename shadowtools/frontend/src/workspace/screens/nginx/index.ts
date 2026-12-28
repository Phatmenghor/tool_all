/* Nginx Tools: one entry per tool from the generated screens.json. */
import { registerToolScreen } from "../../registry";
import type { CodeLanguage, ToolScreen } from "../../lib/types";
import { nginxComposeLayout, nginxOutput } from "./panels";
import table from "./screens.json";

const LANG: Record<string, CodeLanguage> = { nginx: "code", text: "text", json: "json", markdown: "markdown" };

type Row = { basic: string[]; in: string; out: string; output: boolean };

export function nginxScreen(slug: string, row: Row): ToolScreen {
  const editor = row.in === "nginx" || slug === "nginx-regex-tester";
  return {
    layout: editor ? "editor-output" : "form-result",
    ...(editor ? { inlineOptions: row.basic } : { formFields: row.basic }),
    ...(slug === "nginx-docker-compose-nginx-generator" ? { Layout: nginxComposeLayout } : {}),
    live: false,
    regenerate: false,
    inputLanguage: LANG[row.in] ?? "text",
    outputLanguage: LANG[row.out] ?? "text",
    panels: { output: nginxOutput },
  };
}

for (const [slug, row] of Object.entries(table as Record<string, Row>)) registerToolScreen(slug, nginxScreen(slug, row));
