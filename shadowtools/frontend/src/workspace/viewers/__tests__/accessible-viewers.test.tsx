/** Regression coverage for complete code text and nested disclosure lists. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JSZip from "jszip";
import { expect, it } from "vitest";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { translator } from "@/i18n";
import { ArchiveTree } from "../archive-tree";
import { CodeView } from "../code-view";
import { TreeView } from "../tree-view";

it.each(["en", "kh"] as const)("offers a selectable copy of every code line in %s", async (locale) => {
  const user = userEvent.setup();
  const text = Array.from({ length: 600 }, (_, i) => `line ${i + 1}`).join("\n");
  render(
    <I18nPreviewScope locale={locale}>
      <CodeView text={text} aria-label="Output" />
    </I18nPreviewScope>,
  );

  const label = translator(locale)("categoryText.plain_text");
  expect(screen.queryByText("line 600")).not.toBeInTheDocument();
  const toggle = screen.getByRole("button", { name: label, pressed: false });
  await user.tab();
  expect(toggle).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(toggle).toHaveAttribute("aria-pressed", "true");
  await user.tab();
  const plain = screen.getByRole<HTMLTextAreaElement>("textbox", { name: `Output · ${label}` });
  expect(plain).toHaveFocus();
  expect(plain).toHaveAttribute("readonly");
  expect(plain).toHaveValue(text);
  plain.select();
  expect(plain.selectionStart).toBe(0);
  expect(plain.selectionEnd).toBe(text.length);

  await user.tab({ shift: true });
  await user.keyboard("{Enter}");
  expect(plain).not.toBeInTheDocument();
  expect(screen.getByText("line 1")).toBeVisible();
});

it("uses nested JSON lists with keyboard-operated disclosure buttons", async () => {
  const user = userEvent.setup();
  render(<TreeView value={{ folder: { child: 42 } }} />);
  const root = screen.getAllByRole("list")[0];
  const parent = within(root).getByRole("button", { name: /folder/ });
  const children = within(parent.closest("li")!).getByRole("list");
  expect(within(children).getByRole("listitem")).toHaveTextContent("42");
  expect(screen.queryByRole("tree")).not.toBeInTheDocument();

  parent.focus();
  await user.keyboard("{Enter}");
  expect(parent).toHaveAttribute("aria-expanded", "false");
  expect(children).not.toBeInTheDocument();
  expect(parent).toHaveFocus();
  await user.keyboard(" ");
  expect(parent).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("42")).toBeVisible();
});

it("keeps archive actions independent and folder disclosure accurate while filtering", async () => {
  const user = userEvent.setup();
  const zip = new JSZip();
  zip.file("folder/nested/notes.txt", "hello");
  zip.file("folder/other.txt", "other");
  const blob = new Blob([await zip.generateAsync({ type: "arraybuffer" })]);
  const t = translator("kh");
  render(
    <I18nPreviewScope locale="kh">
      <ArchiveTree blob={blob} name="files.zip" />
    </I18nPreviewScope>,
  );

  const list = await screen.findByRole("list", { name: "files.zip" });
  expect(screen.queryByRole("tree")).not.toBeInTheDocument();
  const filter = screen.getByRole("textbox", { name: t("filews.filter") });
  fireEvent.change(filter, { target: { value: "notes" } });
  const folder = within(list).getByRole("button", { name: "nested" });
  const row = within(folder.closest("li")!);
  const files = row.getByRole("list");
  const checkbox = within(files).getByRole("checkbox", { name: "notes.txt" });
  expect(within(files).getByRole("button", { name: t("filews.downloadEntry", { name: "notes.txt" }) })).toBeEnabled();
  checkbox.focus();
  await user.keyboard(" ");
  expect(checkbox).toBeChecked();

  folder.focus();
  await user.keyboard("{Enter}");
  expect(folder).toHaveAttribute("aria-expanded", "false");
  expect(row.queryByRole("list")).not.toBeInTheDocument();
  await user.keyboard("{Enter}");
  expect(folder).toHaveAttribute("aria-expanded", "true");
  expect(row.getByRole("list")).toBeInTheDocument();
});
