// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminEnglishScope, I18nPreviewScope, useOptionalI18n } from "./i18n-provider";
import { translator } from "@/i18n";

function Label() {
  return <p>{useOptionalI18n().t("table.details")}</p>;
}

describe("AdminEnglishScope", () => {
  it("keeps admin words English when the site is in Khmer", () => {
    render(
      <I18nPreviewScope locale="kh">
        <AdminEnglishScope>
          <Label />
        </AdminEnglishScope>
      </I18nPreviewScope>,
    );
    expect(screen.getByText(translator("en")("table.details"))).toBeTruthy();
  });
});
