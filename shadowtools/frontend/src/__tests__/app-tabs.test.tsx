import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppTabs } from "@/components/custom";

const items = [
  { value: "a", label: "Alpha", "data-testid": "t-a", count: 3 },
  { value: "b", label: "Beta", disabled: true },
  { value: "c", label: "Gamma", "data-testid": "t-c", id: "tab-c", controls: "panel-c" },
];

function Host({ onChange }: { onChange?: (v: string) => void }) {
  const [v, setV] = React.useState("a");
  return (
    <AppTabs
      aria-label="Demo"
      look="underline"
      items={items}
      value={v}
      onValueChange={(n) => {
        setV(n);
        onChange?.(n);
      }}
    />
  );
}

describe("AppTabs", () => {
  it("renders a tablist with aria-selected, counts, ids and roving tabindex", () => {
    render(<Host />);
    expect(screen.getByRole("tablist", { name: "Demo" })).toBeTruthy();
    expect(screen.getByTestId("t-a").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("t-a").getAttribute("tabindex")).toBe("0");
    expect(screen.getByTestId("t-c").getAttribute("tabindex")).toBe("-1");
    expect(screen.getByTestId("t-c").getAttribute("aria-controls")).toBe("panel-c");
    expect(screen.getByTestId("t-a").textContent).toContain("3");
  });

  it("changes on click and skips disabled tabs with the arrow keys", () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("c");
    expect(screen.getByTestId("t-c").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith("a");
    fireEvent.click(screen.getByTestId("t-c"));
    expect(onChange).toHaveBeenLastCalledWith("c");
  });
});
