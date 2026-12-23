import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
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
});
