/* Curated Document & Office Tools (7 CLIENT_SIDE; powerpoint-to-images remains SERVER_PYTHON). */
import catalog from "../specs/document-office-tools.json";
import { pickSlugs } from "../shared/report";
import { xkitEngine } from "../shared/xkit";
import { CLIENT_CATEGORY_SLUGS } from "../slugs";
import { CONVERT_HANDLERS } from "./convert";
import { EXCEL_HANDLERS } from "./excel";
import { WORD_HANDLERS } from "./word";

export const OFFICE_ENGINES = pickSlugs(
  xkitEngine(catalog, {
    ...WORD_HANDLERS,
    ...EXCEL_HANDLERS,
    ...CONVERT_HANDLERS,
  }),
  CLIENT_CATEGORY_SLUGS["document-office-tools"],
);
