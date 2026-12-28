/* Turns a category's table of report engines into ClientTools for the shared ClientToolWorkspace.
 * Each category's engines are code-split: a calculator page downloads only the calculator bundle. */
import type { ClientTool } from "@/tools/types";
import { toOutput, type ReportEngine } from "./shared/report";
import { CLIENT_CATEGORY_SLUGS, type ClientCategory } from "./slugs";
import { runtimeT } from "@/i18n/runtime";
import { localizeEngineMessage } from "@/i18n/engine-message";

const CATEGORY_ENGINES: Record<ClientCategory, () => Promise<Record<string, ReportEngine>>> = {
  "calculator-tools": () => import("./calculator").then((m) => m.CALCULATOR_ENGINES),
  "unit-conversion-tools": () => import("./units").then((m) => m.UNIT_ENGINES),
  "date-time-tools": () => import("./datetime").then((m) => m.DATETIME_ENGINES),
  "text-tools": () => import("./text").then((m) => m.TEXT_ENGINES),
  "developer-tools": () => import("./dev").then((m) => m.DEV_ENGINES),
  "color-tools": () => import("./color").then((m) => m.COLOR_ENGINES),
  "security-privacy-tools": () => import("./sec").then((m) => m.SEC_ENGINES),
  "qr-barcode-tools": () => import("./qr").then((m) => m.QR_ENGINES),
  "data-csv-tools": () => import("./csv").then((m) => m.CSV_ENGINES),
  "file-archive-tools": () => import("./archive").then((m) => m.ARCHIVE_ENGINES),
  "image-tools": () => import("./image").then((m) => m.IMAGE_ENGINES),
  "video-tools": () => import("./video").then((m) => m.VIDEO_ENGINES),
  "audio-tools": () => import("./audio").then((m) => m.AUDIO_ENGINES),
  "document-office-tools": () => import("./office").then((m) => m.OFFICE_ENGINES),
  "json-tools": () => import("./json").then((m) => m.JSON_ENGINES),
  "xml-tools": () => import("./xml").then((m) => m.XML_ENGINES),
  "yaml-tools": () => import("./yaml").then((m) => m.YAML_ENGINES),
  "crypto-tools": () => import("./crypto").then((m) => m.CRYPTO_ENGINES),
  "sql-tools": () => import("./sql").then((m) => m.SQL_ENGINES),
  "uuid-id-generators": () => import("./uuid").then((m) => m.UUID_ENGINES),
  "data-generators": () => import("./datagen").then((m) => m.DG_ENGINES),
  "url-tools": () => import("./url").then((m) => m.URL_ENGINES),
  "cron-tools": () => import("./cron").then((m) => m.CRON_ENGINES),
  "docker-tools": () => import("./docker").then((m) => m.DOCKER_ENGINES),
  "git-tools": () => import("./git").then((m) => m.GIT_ENGINES),
  "encoding-tools": () => import("./encoding").then((m) => m.ENCODING_ENGINES),
  "nginx-tools": () => import("./nginx").then((m) => m.NGINX_ENGINES),
  "jwt-tools": () => import("./jwt").then((m) => m.JWT_ENGINES),
  "api-tools": () => import("./api").then((m) => m.API_ENGINES),
};

/** A form-driven tool: options in, JSON report out (rendered by the same KeyValueReport as server results). */
export function buildReportTool(slug: string, engine: ReportEngine): ClientTool {
  return {
    engineCode: slug,
    hideTextInput: true,
    outputLabel: "Result",
    downloadFilename: `${slug}.json`,
    async run(input) {
      try {
        return toOutput(slug, await engine(input));
      } catch (e) {
        // Engines that throw their own error types still answer in the page language.
        if (e instanceof Error) e.message = localizeEngineMessage(e.message);
        throw e;
      }
    },
  };
}

/** Every engine of one category (used by the tool page and the golden-parity tests). */
export const loadCategoryEngines = (category: ClientCategory) => CATEGORY_ENGINES[category]();

export async function loadCategoryTool(category: ClientCategory, slug: string): Promise<ClientTool> {
  const engines = await CATEGORY_ENGINES[category]();
  const engine = engines[slug];
  if (!engine) throw new Error(runtimeT("engineErrors.client.noClientEngineFor", { slug }));
  return buildReportTool(slug, engine);
}

/** slug -> category, for every category-level CLIENT_SIDE tool. */
export const CLIENT_CATEGORY_OF: Record<string, ClientCategory> = Object.fromEntries(
  (Object.entries(CLIENT_CATEGORY_SLUGS) as [ClientCategory, readonly string[]][]).flatMap(([cat, slugs]) => slugs.map((s) => [s, cat])),
);
