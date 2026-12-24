/* Registers workspace screens for all JWT Tools: every tool is an option form (token, key and settings) with a result view. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { registerToolScreen } from "../../registry";
import { JwtInput } from "./input";
import textOutput from "./text-output.json";

const TEXT_OUTPUT = new Set<string>(textOutput);

for (const slug of CLIENT_CATEGORY_SLUGS["jwt-tools"]) {
  registerToolScreen(slug, {
    layout: "form-result",
    panels: { input: JwtInput },
    formFields: "all",
    inputLanguage: "text",
    outputLanguage: TEXT_OUTPUT.has(slug) ? "text" : "json",
    live: false,
    textOnly: true,
  });
}
