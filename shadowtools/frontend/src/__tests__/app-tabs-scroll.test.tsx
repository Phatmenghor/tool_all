import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AppTabs } from "@/components/custom/app-tabs";

it("never scrolls the page to show the active tab", () => {
  const spy = vi.spyOn(Element.prototype, "scrollIntoView");
  render(<AppTabs aria-label="Code" value="b" onValueChange={() => {}} items={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />);
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});
