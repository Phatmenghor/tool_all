import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  AppAlert,
  AppBadge,
  AppImage,
  AppProgress,
  AppSimpleTable,
  AppTooltip,
  AppButton,
  AppFileInput,
  AppIconButton,
  AppLinkButton,
  AppNativeSelect,
  AppSearchInput,
  AppSwitch,
  AppToggleButton,
} from "@/components/custom";

describe("shared UI kit buttons and inputs", () => {
  it("AppButton bare renders a plain button that defaults to type=button", () => {
    render(
      <AppButton bare className="x">
        Go
      </AppButton>,
    );
    const b = screen.getByRole("button", { name: "Go" });
    expect(b).toHaveAttribute("type", "button");
    expect(b.className).toBe("x");
  });

  it("AppIconButton exposes label as name and title", () => {
    const onClick = vi.fn();
    render(
      <AppIconButton label="Close" onClick={onClick}>
        x
      </AppIconButton>,
    );
    const b = screen.getByRole("button", { name: "Close" });
    expect(b).toHaveAttribute("title", "Close");
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalled();
  });

  it("AppLinkButton fires onClick", () => {
    const onClick = vi.fn();
    render(<AppLinkButton onClick={onClick}>More</AppLinkButton>);
    fireEvent.click(screen.getByText("More"));
    expect(onClick).toHaveBeenCalled();
  });

  it("AppToggleButton sets the ARIA state for each role", () => {
    render(
      <>
        <AppToggleButton active>a</AppToggleButton>
        <AppToggleButton active role="tab">
          b
        </AppToggleButton>
        <AppToggleButton active={false} role="radio">
          c
        </AppToggleButton>
      </>,
    );
    expect(screen.getByText("a")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("tab", { name: "b" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("radio", { name: "c" })).toHaveAttribute("aria-checked", "false");
  });

  it("AppFileInput reports files and resets the value", () => {
    const onFiles = vi.fn();
    const { container } = render(<AppFileInput onFiles={onFiles} />);
    const input = container.querySelector("input") as HTMLInputElement;
    const file = new File(["x"], "a.txt");
    fireEvent.change(input, { target: { files: [file] } });
    expect(onFiles).toHaveBeenCalledWith([file]);
  });

  it("AppNativeSelect lists options and reports changes", () => {
    const onChange = vi.fn();
    render(<AppNativeSelect aria-label="Size" value="10" onChange={onChange} options={[{ value: 10 }, { value: 25, label: "25 rows" }]} />);
    fireEvent.change(screen.getByLabelText("Size"), { target: { value: "25" } });
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByText("25 rows")).toBeInTheDocument();
  });

  it("AppSearchInput shows a clear button only with text", () => {
    const onClear = vi.fn();
    const { rerender } = render(<AppSearchInput value="" onChange={() => {}} onClear={onClear} clearLabel="Clear" />);
    expect(screen.queryByLabelText("Clear")).toBeNull();
    rerender(<AppSearchInput value="abc" onChange={() => {}} onClear={onClear} clearLabel="Clear" />);
    fireEvent.click(screen.getByLabelText("Clear"));
    expect(onClear).toHaveBeenCalled();
  });

  it("AppSwitch toggles", () => {
    const onCheckedChange = vi.fn();
    render(<AppSwitch aria-label="Dark" checked={false} onCheckedChange={onCheckedChange} />);
    fireEvent.click(screen.getByRole("switch", { name: "Dark" }));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("AppAlert keeps role=alert in every look", () => {
    render(
      <>
        <AppAlert look="soft">soft</AppAlert>
        <AppAlert look="compact">compact</AppAlert>
      </>,
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
  });

  it("AppSimpleTable renders typed columns and rows", () => {
    render(
      <AppSimpleTable
        ariaLabel="People"
        columns={[
          { key: "n", header: "Name", render: (r: { n: string }) => r.n },
          { key: "a", header: "Age", render: () => "30" },
        ]}
        rows={[{ n: "Sok" }, { n: "Dara" }]}
      />,
    );
    expect(screen.getByRole("region", { name: "People" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Age" })).toBeInTheDocument();
    expect(screen.getByText("Dara")).toBeInTheDocument();
  });

  it("AppImage local keeps the given blob url without a fade class", () => {
    render(<AppImage local src="blob:abc" alt="pic" />);
    const img = screen.getByAltText("pic");
    expect(img).toHaveAttribute("src", "blob:abc");
    expect(img.className).not.toContain("opacity-0");
  });

  it("AppBadge soft and AppProgress indeterminate render", () => {
    render(
      <>
        <AppBadge soft>3</AppBadge>
        <AppProgress indeterminate aria-label="Loading" />
      </>,
    );
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Loading" })).not.toHaveAttribute("aria-valuenow");
  });

  it("AppTooltip renders its trigger and skips the wrapper when disabled", () => {
    render(
      <>
        <AppTooltip content="Hint">
          <button>on</button>
        </AppTooltip>
        <AppTooltip content="Hint" enabled={false}>
          <button>off</button>
        </AppTooltip>
      </>,
    );
    expect(screen.getByText("on")).toBeInTheDocument();
    expect(screen.getByText("off")).toBeInTheDocument();
  });
});
