import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { parseColor } from "@/lib/color";
import { AppColorInput } from "@/components/custom/app-color-input";

describe("parseColor", () => {
  it("reads hex with or without #, short hex and rgb", () => {
    expect(parseColor("#1D4ED8")).toBe("#1d4ed8");
    expect(parseColor("1d4ed8")).toBe("#1d4ed8");
    expect(parseColor("#fff")).toBe("#ffffff");
    expect(parseColor("abc")).toBe("#aabbcc");
    expect(parseColor("rgb(29, 78, 216)")).toBe("#1d4ed8");
    expect(parseColor("29,78,216")).toBe("#1d4ed8");
    expect(parseColor("rgba(255, 0, 0, 0.5)")).toBe("#ff0000");
  });
  it("rejects what is not a colour", () => {
    expect(parseColor("")).toBeNull();
    expect(parseColor("#12")).toBeNull();
    expect(parseColor("rgb(300, 0, 0)")).toBeNull();
    expect(parseColor("hello world")).toBeNull();
  });
});

describe("AppColorInput", () => {
  it("applies a typed colour at once and normalizes it", () => {
    const onChange = vi.fn();
    render(<AppColorInput value="#000000" onChange={onChange} aria-label="Text color" />);
    fireEvent.change(screen.getByTestId("color-text"), { target: { value: "rgb(29, 78, 216)" } });
    expect(onChange).toHaveBeenLastCalledWith("#1d4ed8");
  });
  it("uses the picker on the left", () => {
    const onChange = vi.fn();
    render(<AppColorInput value="#000000" onChange={onChange} />);
    fireEvent.change(screen.getByTestId("color-swatch"), { target: { value: "#ff0000" } });
    expect(onChange).toHaveBeenLastCalledWith("#ff0000");
  });
  it("flags an invalid colour and reverts it on blur", () => {
    const onChange = vi.fn();
    render(<AppColorInput id="c" value="#123456" onChange={onChange} />);
    const box = screen.getByTestId("color-text");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "#12" } });
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/Not a colour/)).toBeInTheDocument();
    fireEvent.blur(box);
    expect(box).toHaveValue("#123456");
    expect(onChange).not.toHaveBeenCalled();
  });
});
