/* Turns a category's table of report engines into ClientTools for the shared ClientToolWorkspace.
 * Each category's engines are code-split: a calculator page downloads only the calculator bundle. */
import type { ClientTool } from "@/tools/types";
import { toOutput, type ReportEngine } from "./shared/report";
import { CLIENT_CATEGORY_SLUGS, type ClientCategory } from "./slugs";

const CATEGORY_ENGINES: Record<ClientCategory, () => Promise<Record<string, ReportEngine>>> = {
  "calculator-tools": () => import("./calculator").then((m) => m.CALCULATOR_ENGINES),
};

/** A form-driven tool: options in, JSON report out (rendered by the same KeyValueReport as server results). */
export function buildReportTool(slug: string, engine: ReportEngine): ClientTool {
  return {
    engineCode: slug,
    hideTextInput: true,
    outputLabel: "Result",
    downloadFilename: `${slug}.json`,
    async run(input) {
      return toOutput(slug, await engine(input));
    },
  };
}

/** Every engine of one category (used by the tool page and the golden-parity tests). */
export const loadCategoryEngines = (category: ClientCategory) => CATEGORY_ENGINES[category]();

export async function loadCategoryTool(category: ClientCategory, slug: string): Promise<ClientTool> {
  const engines = await CATEGORY_ENGINES[category]();
  const engine = engines[slug];
  if (!engine) throw new Error(`No client engine for ${slug}`);
  return buildReportTool(slug, engine);
}

/** slug -> category, for every category-level CLIENT_SIDE tool. */
export const CLIENT_CATEGORY_OF: Record<string, ClientCategory> = Object.fromEntries(
  (Object.entries(CLIENT_CATEGORY_SLUGS) as [ClientCategory, readonly string[]][]).flatMap(([cat, slugs]) => slugs.map((s) => [s, cat])),
);
