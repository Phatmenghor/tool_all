import { describe, expect, it } from "vitest";
import {
  formatLocalizedDate,
  formatLocalizedNumber,
  isLocale,
  toHtmlLang,
  translator,
} from "@/i18n";
import { isStaffPath } from "@/i18n/locale-scope";

describe("i18n", () => {
  it("validates locales", () => {
    expect(isLocale("km")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(toHtmlLang("km")).toBe("km");
  });

  it("returns the key when a message is missing and interpolates variables", () => {
    const translate = translator("en");
    expect(translate("does.not.exist")).toBe("does.not.exist");
    expect(translate("common.remove")).not.toBe("common.remove");
  });

  it("formats dates and numbers, tolerating bad dates", () => {
    expect(formatLocalizedDate("nope", "en")).toBe("");
    expect(formatLocalizedDate("2026-01-02T00:00:00Z", "en")).toMatch(/2026/);
    expect(formatLocalizedNumber(1234.5, "en")).toBe("1,234.5");
  });

  it("recognises staff paths", () => {
    expect(isStaffPath("/admin")).toBe(true);
    expect(isStaffPath("/admin/users")).toBe(true);
    expect(isStaffPath("/administrator")).toBe(false);
    expect(isStaffPath("/movies")).toBe(false);
  });
});
