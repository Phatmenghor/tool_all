/* Turns a catalog's table of report engines into ClientTools for the shared ClientToolWorkspace.
 * Each catalog's engines are code-split: a calculator page downloads only the calculator bundle. */
import type { ClientTool } from "@/tools/types";
import { toOutput, type ReportEngine } from "./shared/report";
import { CLIENT_CATALOG_SLUGS, type ClientCatalog } from "./slugs";
import { runtimeT } from "@/i18n/runtime";

const CATALOG_ENGINES: Record<ClientCatalog, () => Promise<Record<string, ReportEngine>>> = {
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

/** Every engine of one catalog (used by the tool page and the golden-parity tests). */
export const loadCatalogEngines = (catalog: ClientCatalog) => CATALOG_ENGINES[catalog]();

export async function loadCatalogTool(catalog: ClientCatalog, slug: string): Promise<ClientTool> {
  const engines = await CATALOG_ENGINES[catalog]();
  const engine = engines[slug];
  if (!engine) throw new Error(runtimeT("engineErrors.client.noClientEngineFor", { slug }));
  return buildReportTool(slug, engine);
}

/** slug -> catalog, for every catalog-level CLIENT_SIDE tool. */
export const CLIENT_CATALOG_OF: Record<string, ClientCatalog> = Object.fromEntries(
  (Object.entries(CLIENT_CATALOG_SLUGS) as [ClientCatalog, readonly string[]][]).flatMap(([cat, slugs]) => slugs.map((s) => [s, cat])),
);
