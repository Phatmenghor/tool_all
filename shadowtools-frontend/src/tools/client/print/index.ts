/* All 20 Printing & Scanning Tools (100% browser-side, port of print_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/printing-scanning-tools.json";
import { xkitEngine } from "../shared/xkit";
import { PRINT_CALC_HANDLERS } from "./calcs";
import { PRINT_SCAN_HANDLERS } from "./scan";
import { PRINT_SHEET_HANDLERS } from "./sheets";

export const PRINT_ENGINES = xkitEngine(catalog, {
  ...PRINT_CALC_HANDLERS,
  ...PRINT_SHEET_HANDLERS,
  ...PRINT_SCAN_HANDLERS,
});
