/** Tests that PDF catalog text is localised at render time and falls back to English. */
import { describe, expect, it } from "vitest";
import { MIGRATED_PDF_TOOLS } from "@/tools/pdf/catalog";
import { catalogTextKey, localizeCatalogText } from "../catalog-text";
import { translator } from "../index";

describe("localizeCatalogText", () => {
  const kh = translator("kh");

  it("translates known text and keeps unknown text", () => {
    expect(localizeCatalogText(kh, "Position")).toBe("ទីតាំង");
    expect(localizeCatalogText(kh, "Unknown phrase")).toBe("Unknown phrase");
    expect(localizeCatalogText(kh, undefined)).toBeUndefined();
  });

  it("covers every label, hint and option of the PDF tools", () => {
    const missing: string[] = [];
    for (const c of Object.values(MIGRATED_PDF_TOOLS)) {
      const texts = [c.dropPrompt, c.dropHint];
      for (const o of c.options) texts.push(o.label, ...(o.help ? [o.help] : []), ...(o.options ?? []).map((p) => p.label));
      for (const x of texts) {
        const key = `catalogText.${catalogTextKey(x)}`;
        const symbolic = !/[A-Za-z]{3,}/.test(x) || /^[ivxIVX, ]+$/.test(x) || /\d+ × \d/.test(x);
        if (!symbolic && kh(key) === key) missing.push(x);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });
});
