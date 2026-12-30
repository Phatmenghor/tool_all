/** Regression coverage for keyboard use of the image filmstrip. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { translator } from "@/i18n";
import { ImageFilmstrip } from "../image-filmstrip";

vi.mock("../image-display", () => ({ useDisplayImage: () => ({ image: null }) }));

it("exposes separate actions and keeps focus on the reordered image", async () => {
  const user = userEvent.setup();
  function Filmstrip() {
    const [files, setFiles] = useState(() => [new File([], "one.png"), new File([], "two.png")]);
    const [selected, setSelected] = useState(0);
    return (
      <ImageFilmstrip
        files={files}
        selected={selected}
        onSelect={setSelected}
        onRemove={vi.fn()}
        onAdd={vi.fn()}
        onMove={(from, to) => {
          const reordered = [...files];
          const [moved] = reordered.splice(from, 1);
          reordered.splice(to, 0, moved);
          setFiles(reordered);
          setSelected(to);
        }}
      />
    );
  }

  render(<Filmstrip />);
  const list = screen.getByRole("list", { name: "Your images" });
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(within(list).getAllByRole("listitem")).toHaveLength(3);

  const first = within(list).getByRole("button", { name: "one.png" });
  expect(first).toHaveAttribute("aria-pressed", "true");
  await user.tab();
  expect(first).toHaveFocus();
  await user.tab();
  expect(within(list).getByRole("button", { name: "Remove: one.png" })).toHaveFocus();
  await user.tab();
  const later = within(list).getByRole("button", { name: "Move later: one.png" });
  expect(later).toHaveFocus();
  expect(later.parentElement).toHaveClass("md:group-focus-within:opacity-100");
  await user.keyboard("{Enter}");
  expect(within(list).getAllByRole("listitem")[1]).toContainElement(document.activeElement as HTMLElement);
  expect(within(list).getByRole("button", { name: "one.png" })).toHaveFocus();
});

it("uses Khmer labels for filmstrip actions", () => {
  const t = translator("kh");
  render(
    <I18nPreviewScope locale="kh">
      <ImageFilmstrip files={[new File([], "one.png")]} selected={0} onSelect={vi.fn()} onRemove={vi.fn()} />
    </I18nPreviewScope>,
  );
  const list = screen.getByRole("list", { name: t("imageStudio.filmstrip") });
  expect(within(list).getByRole("button", { name: `${t("imageStudio.remove")}: one.png` })).toBeInTheDocument();
});
