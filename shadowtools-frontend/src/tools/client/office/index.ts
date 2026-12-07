/* 24 Document & Office Tools (port of office_*.py; 10 LibreOffice/ODF/RTF/PPTX tools remain SERVER_PYTHON). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/document-office-tools.json";
import { xkitEngine } from "../shared/xkit";
import { CONVERT_HANDLERS } from "./convert";
import { EXCEL_HANDLERS } from "./excel";
import { PPTX_HANDLERS } from "./pptx";
import { WORD_HANDLERS } from "./word";

export const OFFICE_ENGINES = xkitEngine(catalog, {
  ...WORD_HANDLERS,
  ...EXCEL_HANDLERS,
  ...PPTX_HANDLERS,
  ...CONVERT_HANDLERS,
});
