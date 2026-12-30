import { describe, expect, it } from "vitest";
import { PAGE_NUMBER_FORMATS, formatPageNumber } from "../watermark-styles";

describe("page number formats", () => {
  it("formats every style", () => {
    const out = Object.fromEntries(PAGE_NUMBER_FORMATS.map((f) => [f.value, formatPageNumber(f.value, 4, 12)]));
    expect(out).toMatchObject({
      n: "4",
      "n-of-total": "4 / 12",
      "n-of-total-word": "4 of 12",
      "page-n": "Page 4",
      "page-n-of-total": "Page 4 of 12",
      "p-n": "p. 4",
      dash: "- 4 -",
      paren: "(4)",
      bracket: "[4]",
      pad2: "04",
      pad3: "004",
      "roman-lower": "iv",
      "roman-upper": "IV",
      "alpha-upper": "D",
      "alpha-lower": "d",
    });
    expect(formatPageNumber("alpha-upper", 27, 30)).toBe("AA");
    expect(formatPageNumber("roman-upper", 1994, 2000)).toBe("MCMXCIV");
  });
});
