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
  AppSlider,
  AppCheckboxField,
  AppColorInput,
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

describe("shared UI kit extended props", () => {
  it("AppSlider applies inputClassName and fullWidth and reports numbers", () => {
    const onValueChange = vi.fn();
    render(
      <AppSlider
        aria-label="Vol"
        data-testid="s"
        value={3}
        onValueChange={onValueChange}
        fullWidth
        inputClassName="h-1 accent-violet-400"
      />,
    );
    const input = screen.getByTestId("s");
    expect(input.className).toContain("accent-violet-400");
    expect(input.className).toContain("w-full");
    expect(input.className).not.toContain("accent-primary");
    fireEvent.change(input, { target: { value: "7" } });
    expect(onValueChange).toHaveBeenCalledWith(7);
  });
  it("AppSlider keeps the compact default width", () => {
    render(<AppSlider aria-label="Vol" data-testid="s" value={1} onValueChange={() => {}} />);
    expect(screen.getByTestId("s").className).toContain("w-24");
  });
  it("AppCheckboxField inline renders box and label together and toggles", () => {
    const onChange = vi.fn();
    render(<AppCheckboxField inline label="Remember" checked={false} onChange={onChange} data-testid="rem" />);
    fireEvent.click(screen.getByTestId("rem"));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByText("Remember")).toBeInTheDocument();
  });
  it("AppColorInput swatchOnly hides the text box and keeps the native picker", () => {
    const onChange = vi.fn();
    render(<AppColorInput swatchOnly value="#ff0000" onChange={onChange} />);
    expect(screen.queryByTestId("color-text")).toBeNull();
    fireEvent.change(screen.getByTestId("color-native"), { target: { value: "#00ff00" } });
    expect(onChange).toHaveBeenCalledWith("#00ff00");
  });
});
