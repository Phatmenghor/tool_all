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
  ["mime-type-detector", "0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A", "image/png"],
  ["mime-type-detector", "89:50:4E:47:0D:0A:1A:0A", "image/png"],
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
    await waitFor(() => expect(screen.getByTestId("result-report").textContent?.toLowerCase()).toContain(expected.toLowerCase()));
  });

  it("labels the box, format picker and automatic choice in Khmer", async () => {
    show("mime-type-detector", "kh");
    expect(await screen.findByLabelText("ឬបិទភ្ជាប់ hex, Base64 ឬ data URI")).toBeInTheDocument();
    expect(screen.getByLabelText("ទម្រង់បញ្ចូល")).toBeInTheDocument();
    expect(screen.getByText("ស្វ័យប្រវត្តិ")).toBeInTheDocument();
  });

  it("guides empty input and enables Clear when only pasted bytes are present", async () => {
    show("mime-type-detector", "en");
    const box = await screen.findByLabelText("Or paste hex, Base64 or a data URI");
    expect(screen.getByTestId("workspace-run")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("submit-hint")).toHaveTextContent("Choose a file or paste data to run.");
    fireEvent.change(box, { target: { value: "89 50 4E 47" } });
    fireEvent.click(screen.getByTestId("workspace-clear"));
    expect(box).toHaveValue("");
  });
});

describe("encoding workspace examples", () => {
  it("uses the edited text after loading a Base64 example", async () => {
    show("base64-encoder-decoder", "en");
    fireEvent.click(await screen.findByRole("button", { name: "Basic example" }));
    const [editor] = screen.getAllByRole("textbox");
    fireEvent.change(editor, { target: { value: "foobar" } });
    expect(screen.getByLabelText("Operation")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("workspace-run"));
    expect(await screen.findByTestId("result-code")).toHaveTextContent("Zm9vYmFy"); // RFC 4648, section 10.
  });

  it("loads an embedded file, applies its options, and renders copyable Base64 inline", async () => {
    show("file-to-base64", "en");
    expect(await screen.findByText(/up to 16 MB/i)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Basic example" }));
    expect(screen.getByTestId("file-queue")).toHaveTextContent("hello.txt");
    fireEvent.click(screen.getByTestId("workspace-run"));
    expect(await screen.findByTestId("result-code")).toHaveTextContent("aGVsbG8gZW5jb2Rpbmc=");
    expect(screen.getByTestId("result-copy")).toBeInTheDocument();
  });

  it("switches from a file detector's file sample to its paste sample", async () => {
    show("mime-type-detector", "en");
    fireEvent.click(await screen.findByRole("button", { name: "Basic example" }));
    expect(screen.getByTestId("file-queue")).toHaveTextContent("photo.png");
    expect(screen.queryByLabelText("Or paste hex, Base64 or a data URI")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Advanced example" }));
    expect(screen.queryByTestId("file-queue")).not.toBeInTheDocument();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Or paste hex, Base64 or a data URI").value).toMatch(/^JVBER/);
    fireEvent.click(screen.getByTestId("workspace-run"));
    expect(await screen.findByTestId("result-report")).toHaveTextContent("application/pdf");
  });

  it("puts the search and section filters in the reference form", async () => {
    show("encoding-security-best-practices", "en");
    expect(await screen.findByTestId("form-pane")).toBeInTheDocument();
    expect(screen.getByLabelText("Search entries")).toBeInTheDocument();
    expect(screen.getByLabelText("Section")).toBeInTheDocument();
  });
});
