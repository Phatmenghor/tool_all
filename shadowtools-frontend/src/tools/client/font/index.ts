/* 20 Font & Typography Tools (port of font_preview/font_css/font_math/font_files; font-subsetter & font-file-converter remain SERVER_PYTHON). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/font-typography-tools.json";
import { xkitEngine } from "../shared/xkit";
import { FONT_CSS_HANDLERS } from "./css";
import { FONT_FILE_HANDLERS } from "./files";
import { FONT_MATH_HANDLERS } from "./math";

export const FONT_ENGINES = xkitEngine(catalog, {
  ...FONT_CSS_HANDLERS,
  ...FONT_MATH_HANDLERS,
  ...FONT_FILE_HANDLERS,
});
