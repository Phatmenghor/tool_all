/* URL tools share the editor and form layouts with family-specific field placement. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { GROUP_OF } from "@/tools/client/url/groups";
import { registerToolScreen } from "../../registry";
import { UrlCompactFormLayout, UrlEditorLayout, UrlFormLayout, UrlResultPane } from "./panels";
import { URL_EDITOR_SLUGS } from "./slug-sets";

const SHORT_LINK_FORMS = new Set([
  "url-shortener",
  "custom-short-url-generator",
  "temporary-short-url-generator",
  "expiring-short-url-generator",
  "password-protected-short-url-generator",
  "short-url-alias-validator",
  "short-url-management",
  "short-url-click-analytics",
  "short-url-expiration-checker",
]);

const INLINE_OPTIONS: Record<string, string[]> = {
  "bulk-url-shortener": ["expiresInMinutes"],
  "url-list-splitter": ["by", "size"],
};

for (const slug of CLIENT_CATEGORY_SLUGS["url-tools"]) {
  const group = GROUP_OF[slug];
  const reference = group === "learning-references";
  const compactForm = reference || SHORT_LINK_FORMS.has(slug);
  const editor = URL_EDITOR_SLUGS.has(slug) && !compactForm;
  registerToolScreen(slug, {
    layout: editor ? "editor-output" : "form-result",
    Layout: editor ? UrlEditorLayout : compactForm ? UrlCompactFormLayout : UrlFormLayout,
    panels: { output: UrlResultPane },
    ...(compactForm && { formFields: "all" }),
    ...(editor && { inlineOptions: ["format", ...(INLINE_OPTIONS[slug] ?? [])] }),
    inputLanguage: "text",
    outputLanguage: reference ? "markdown" : group === "programming-integration" ? "code" : "text",
    live: false,
    regenerate: false,
  });
}
