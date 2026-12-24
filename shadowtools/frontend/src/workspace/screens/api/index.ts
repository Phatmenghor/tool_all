/* Registers workspace screens for all API Tools from the generated UI metadata. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { API_UI } from "@/tools/client/api/ui-meta";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { apiInputNotice } from "./notices";

for (const slug of CLIENT_CATEGORY_SLUGS["api-tools"]) {
  const row = API_UI[slug];
  const hasNotice = Boolean(row && (row[1] === "network" || row[1] === "inspector" || row[2] === 1));
  registerToolScreen(slug, {
    layout: row?.[0] === "e" ? "editor-output" : "form-result",
    inputLanguage: (row?.[3] ?? "text") as CodeLanguage,
    outputLanguage: (row?.[4] ?? "text") as CodeLanguage,
    live: false,
    panels: hasNotice ? { inputNotice: apiInputNotice } : {},
  });
}
