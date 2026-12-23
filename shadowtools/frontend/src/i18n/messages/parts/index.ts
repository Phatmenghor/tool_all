/** Translation part files: add `<area>.en.json` and `<area>.kh.json` next to this file and list them below. */
import adminCategoriesEn from "./admin-categories.en.json";
import adminCategoriesKh from "./admin-categories.kh.json";
import categoriesEn from "./categories.en.json";
import categoriesKh from "./categories.kh.json";
import nginxToolsEn from "./nginx-tools.en.json";
import nginxToolsKh from "./nginx-tools.kh.json";
import nginxScanEn from "./nginx-scan.en.json";
import nginxScanKh from "./nginx-scan.kh.json";
import xmlToolsEn from "./xml-tools.en.json";
import xmlToolsKh from "./xml-tools.kh.json";
import docsEn from "./docs.en.json";
import docsKh from "./docs.kh.json";

export const partsEn: Record<string, unknown>[] = [categoriesEn, docsEn, adminCategoriesEn, nginxToolsEn, nginxScanEn, xmlToolsEn];
export const partsKh: Record<string, unknown>[] = [categoriesKh, docsKh, adminCategoriesKh, nginxToolsKh, nginxScanKh, xmlToolsKh];
