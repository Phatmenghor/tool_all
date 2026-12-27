import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { ToolTitle } from "./tool-title";

afterEach(() => vi.restoreAllMocks());

it.each([
  ["en", "Long tool name", "Show full tool name"],
  ["kh", "ឈ្មោះឧបករណ៍វែង", "បង្ហាញឈ្មោះឧបករណ៍ពេញ"],
] as const)("reveals a clipped %s title from the keyboard", async (locale, title, label) => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(90);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(150);
  const user = userEvent.setup();
  render(
    <I18nPreviewScope locale={locale}>
      <ToolTitle as="h1" title={title} />
    </I18nPreviewScope>,
  );
  expect(screen.getByRole("heading", { name: title })).toBeVisible();
  await user.tab();
  expect(screen.getByRole("button", { name: label })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("dialog", { name: label })).toHaveTextContent(title);
});
