/* Turns a category's table of report engines into ClientTools for the shared ClientToolWorkspace.
 * Each category's engines are code-split: a calculator page downloads only the calculator bundle. */
import type { ClientTool } from "@/tools/types";
import { toOutput, type ReportEngine } from "./shared/report";
import { CLIENT_CATEGORY_SLUGS, type ClientCategory } from "./slugs";

const CATEGORY_ENGINES: Record<ClientCategory, () => Promise<Record<string, ReportEngine>>> = {
  "calculator-tools": () => import("./calculator").then((m) => m.CALCULATOR_ENGINES),
  "unit-conversion-tools": () => import("./units").then((m) => m.UNIT_ENGINES),
  "date-time-tools": () => import("./datetime").then((m) => m.DATETIME_ENGINES),
  "random-generator-tools": () => import("./random").then((m) => m.RANDOM_ENGINES),
  "text-tools": () => import("./text").then((m) => m.TEXT_ENGINES),
  "developer-tools": () => import("./dev").then((m) => m.DEV_ENGINES),
  "color-tools": () => import("./color").then((m) => m.COLOR_ENGINES),
  "cooking-recipe-tools": () => import("./cook").then((m) => m.COOK_ENGINES),
  "health-fitness-tools": () => import("./health").then((m) => m.HEALTH_ENGINES),
  "real-estate-tools": () => import("./est").then((m) => m.EST_ENGINES),
  "engineering-science-tools": () => import("./sci").then((m) => m.SCI_ENGINES),
  "api-integration-tools": () => import("./api").then((m) => m.API_ENGINES),
  "seo-website-tools": () => import("./seo").then((m) => m.SEO_ENGINES),
  "system-admin-tools": () => import("./sysadmin").then((m) => m.SYSADMIN_ENGINES),
  "data-visualization-tools": () => import("./chart").then((m) => m.CHART_ENGINES),
  "legal-compliance-tools": () => import("./legal").then((m) => m.LEGAL_ENGINES),
  "household-daily-life-tools": () => import("./home").then((m) => m.HOME_ENGINES),
  "education-career-forms-tools": () => import("./edu").then((m) => m.EDU_ENGINES),
  "project-productivity-tools": () => import("./proj").then((m) => m.PROJ_ENGINES),
  "ai-prompt-utilities": () => import("./prompt").then((m) => m.PROMPT_ENGINES),
  "business-ecommerce-tools": () => import("./biz").then((m) => m.BIZ_ENGINES),
  "email-communication-tools": () => import("./email").then((m) => m.EMAIL_ENGINES),
  "accounting-invoicing-tools": () => import("./acct").then((m) => m.ACCT_ENGINES),
  "database-tools": () => import("./db").then((m) => m.DB_ENGINES),
  "security-privacy-tools": () => import("./sec").then((m) => m.SEC_ENGINES),
  "social-media-tools": () => import("./social").then((m) => m.SOCIAL_ENGINES),
  "location-geography-tools": () => import("./geo").then((m) => m.GEO_ENGINES),
  "qr-barcode-tools": () => import("./qr").then((m) => m.QR_ENGINES),
  "data-csv-tools": () => import("./csv").then((m) => m.CSV_ENGINES),
  "file-archive-tools": () => import("./archive").then((m) => m.ARCHIVE_ENGINES),
  "printing-scanning-tools": () => import("./print").then((m) => m.PRINT_ENGINES),
  "font-typography-tools": () => import("./font").then((m) => m.FONT_ENGINES),
  "gif-animation-tools": () => import("./gif").then((m) => m.GIF_ENGINES),
  "image-tools": () => import("./image").then((m) => m.IMAGE_ENGINES),
  "document-office-tools": () => import("./office").then((m) => m.OFFICE_ENGINES),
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
