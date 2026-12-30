import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppTabs, AppTabPanels } from "../app-tabs";
import { AppSwitch } from "../app-switch";
import { AppSegmentBar } from "../app-segment-bar";

function Views() {
  const [view, setView] = useState("Input");
  const values = ["Input", "History", "Output"];
  return (
    <>
      <AppTabs
        aria-label="Workspace"
        panelIdPrefix="views"
        value={view}
        onValueChange={setView}
        items={values.map((value) => ({ value, label: value, disabled: value === "History" }))}
      />
      <AppTabPanels idPrefix="views" values={values} activeValue={view}>
        {view}
      </AppTabPanels>
    </>
  );
}

it("keeps focus, selection and panel labels together across disabled tabs and wraparound", async () => {
  const user = userEvent.setup();
  render(<Views />);
  expect(screen.getByRole("tablist", { name: "Workspace" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "History" })).toBeDisabled();
  await user.tab();
  expect(screen.getByRole("tab", { name: "Input" })).toHaveFocus();
  for (const [key, name] of [
    ["ArrowRight", "Output"],
    ["ArrowRight", "Input"],
    ["ArrowLeft", "Output"],
    ["Home", "Input"],
    ["End", "Output"],
  ]) {
    await user.keyboard(`{${key}}`);
    const tab = screen.getByRole("tab", { selected: true });
    const panel = screen.getByRole("tabpanel");
    expect(tab).toHaveFocus();
    expect(tab).toHaveAccessibleName(name);
    expect(panel).toHaveAccessibleName(name);
    expect(tab).toHaveAttribute("aria-controls", panel.id);
    expect(screen.getAllByRole("tab").filter((t) => t.tabIndex === 0)).toEqual([tab]);
  }
  await user.tab();
  expect(screen.getByRole("tabpanel")).toHaveFocus();
});

it("skips disabled settings and activates the named Khmer switch with Space", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <>
      <AppSwitch disabled checked aria-label="Locked" onCheckedChange={change} />
      <AppSwitch checked={false} aria-label="បង្ហាញលទ្ធផល" onCheckedChange={change} />
    </>,
  );
  await user.tab();
  expect(screen.getByRole("switch", { name: "បង្ហាញលទ្ធផល", checked: false })).toHaveFocus();
  await user.keyboard(" ");
  expect(change).toHaveBeenCalledExactlyOnceWith(true);
});

it("names marked page tabs and supports native Enter activation", async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  render(
    <AppSegmentBar count={3} active={2} marks={{ 2: 1 }} onSelect={select} labelFor={(page, marks) => `Page ${page}, marks ${marks}`} />,
  );
  expect(screen.getByRole("tab", { selected: true })).toHaveAccessibleName("Page 2, marks 1");
  screen.getByRole("tab", { name: "Page 3, marks 0" }).focus();
  await user.keyboard("{Enter}");
  expect(select).toHaveBeenCalledExactlyOnceWith(3);
});

it("W47: arrow keys, Home and End move focus between page tabs without selecting", async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  render(<AppSegmentBar count={3} active={1} onSelect={select} />);
  const [first, second, third] = screen.getAllByRole("tab");
  first.focus();
  await user.keyboard("{ArrowRight}");
  expect(second).toHaveFocus();
  await user.keyboard("{End}");
  expect(third).toHaveFocus();
  await user.keyboard("{ArrowRight}");
  expect(third).toHaveFocus();
  await user.keyboard("{ArrowLeft}");
  expect(second).toHaveFocus();
  await user.keyboard("{Home}");
  expect(first).toHaveFocus();
  expect(select).not.toHaveBeenCalled();
});
