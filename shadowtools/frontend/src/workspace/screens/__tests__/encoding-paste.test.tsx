/* File detectors must offer the pasted hex / Base64 / data URI box that their messages mention, in English and Khmer. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import type { ToolDetail } from "@/features/categories";
import { I18nPreviewScope } from "@/context/i18n-provider";
import workspaceReducer from "../../state/workspace-slice";
import { ToolWorkspaceHost } from "../../host";
import "../index";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

// The definitions the app really serves: the seeded JSON of the encoding tools.
const sql = readFileSync(join(__dirname, "../../../../../backend/src/main/resources/db/migration/V62__encoding.sql"), "utf8");
const definitionOf = (slug: string): ToolDetail["definition"] => {
  const line = sql.split("\n").find((l) => l.startsWith("SELECT ") && l.includes(`'${slug}'`))!;
  const json = line.slice(line.indexOf(`'{"files"`) + 1, line.lastIndexOf("}'") + 1);
  return JSON.parse(json.replace(/''/g, "'"));
};

const show = (slug: string, locale: "en" | "kh") =>
  render(
    <Provider store={configureStore({ reducer: { workspace: workspaceReducer } })}>
      <I18nPreviewScope locale={locale}>
        <ToolWorkspaceHost
          detail={
            {
              tool: { id: slug, slug, name: slug, categorySlug: "encoding-tools", engineCode: slug, status: "READY", usable: true },
              definition: definitionOf(slug),
              related: [],
            } as unknown as ToolDetail
          }
        />
      </I18nPreviewScope>
    </Provider>,
  );

afterEach(() => window.localStorage.clear());

const CASES: [string, string, string][] = [
  ["mime-type-detector", "89 50 4E 47 0D 0A 1A 0A", "image/png"],
  ["file-signature-detector", "1F 8B 08 00 00 00 00 00", "Gzip"],
  ["file-encoding-detector", "data:text/plain;base64,aMOpbGxv", "utf-8"],
  ["compression-format-detector", "H4sIAAAAAAAC/8tIzcnJV8hAJwHjUT2NFwAAAA==", "gzip"],
];

describe("pasted input of the file detectors", () => {
  it.each(CASES)("%s runs on pasted text and shows the result without a download step", async (slug, pasted, expected) => {
    show(slug, "en");
    const box = await screen.findByLabelText("Or paste hex, Base64 or a data URI");
    fireEvent.change(box, { target: { value: pasted } });
    fireEvent.click(screen.getByTestId("workspace-run"));
    await waitFor(() => expect(document.body.textContent?.toLowerCase()).toContain(expected.toLowerCase()));
  });

  it("labels the box in Khmer", async () => {
    show("mime-type-detector", "kh");
    expect(await screen.findByLabelText("ឬបិទភ្ជាប់ hex, Base64 ឬ data URI")).toBeInTheDocument();
  });
});
