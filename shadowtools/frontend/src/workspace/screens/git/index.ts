/* Registers workspace screens for all Git tools: text-box tools use the editor/output layout, generators use the form layout. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/git/groups";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { GitEditorLayout, GitResultPane } from "./panels";
import { GIT_EDITOR_SLUGS } from "./slug-sets";

const OUTPUT_LANG: Record<string, CodeLanguage> = {
  "git-hooks-and-automation": "code",
  "git-command-generators": "code",
};

const INLINE_OPTIONS: Record<string, string[]> = {
  "git-log-filter": ["author", "text"],
  "git-log-formatter": ["preset"],
  "git-log-search-tool": ["query", "where"],
  "git-patch-splitter": ["by"],
};

const INPUT_LANG: Record<string, CodeLanguage> = {
  "gitlab-ci-cd-yaml-formatter": "yaml",
  "readme-markdown-preview": "markdown",
};

for (const slug of CLIENT_CATEGORY_SLUGS["git-tools"]) {
  const group = GROUP_OF[slug] ?? "";
  const editor = GIT_EDITOR_SLUGS.has(slug);
  registerToolScreen(slug, {
    layout: editor ? "editor-output" : "form-result",
    ...(editor && { Layout: GitEditorLayout }),
    panels: { output: GitResultPane },
    ...(editor && { inlineOptions: ["format", ...(INLINE_OPTIONS[slug] ?? [])] }),
    inputLanguage: INPUT_LANG[slug] ?? "text",
    outputLanguage: OUTPUT_LANG[group] ?? "text",
    live: false,
    regenerate: false,
  });
}
