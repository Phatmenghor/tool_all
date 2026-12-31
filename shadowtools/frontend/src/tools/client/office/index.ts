/* Curated Document & Office Tools (all 8 CLIENT_SIDE). */
import category from "../specs/document-office-tools.json";
import { pickSlugs } from "../shared/report";
import { xkitEngine } from "../shared/xkit";
import { CLIENT_CATEGORY_SLUGS } from "../slugs";
import { CONVERT_HANDLERS } from "./convert";
import { EXCEL_HANDLERS } from "./excel";
import { PPTX_HANDLERS } from "./pptx";
import { WORD_HANDLERS } from "./word";

export const OFFICE_ENGINES = pickSlugs(
  xkitEngine(category, {
    ...WORD_HANDLERS,
    ...EXCEL_HANDLERS,
    ...CONVERT_HANDLERS,
    ...PPTX_HANDLERS,
  }),
  CLIENT_CATEGORY_SLUGS["document-office-tools"],
);
