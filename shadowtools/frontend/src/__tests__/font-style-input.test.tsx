import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppFontStyleInput } from "@/components/custom/app-font-style-input";
import { HeaderFooterFields } from "@/components/tools/pdf/header-footer-fields";

const defaults = { size: 10, color: "#3f3f46" };

describe("AppFontStyleInput", () => {
  it("starts on the default style and sets size and colour", () => {
    const onChange = vi.fn();
    render(<AppFontStyleInput id="s" value={{ size: "", color: "" }} defaults={defaults} onChange={onChange} />);
    expect(screen.getByTestId("s-size")).toHaveAttribute("placeholder", "10");
    expect(screen.queryByTestId("s-reset")).toBeNull();
    fireEvent.change(screen.getByTestId("s-size"), { target: { value: "18" } });
    expect(onChange).toHaveBeenLastCalledWith({ size: 18, color: "" });
    fireEvent.change(screen.getByTestId("s-color"), { target: { value: "#ff0000" } });
    expect(onChange).toHaveBeenLastCalledWith({ size: "", color: "#ff0000" });
  });
  it("resets its own style back to the default", () => {
    const onChange = vi.fn();
    render(<AppFontStyleInput id="s" value={{ size: 18, color: "#ff0000" }} defaults={defaults} onChange={onChange} />);
    fireEvent.click(screen.getByTestId("s-reset"));
    expect(onChange).toHaveBeenLastCalledWith({ size: "", color: "", bold: "" });
  });
  it("toggles bold from the default weight", () => {
    const onChange = vi.fn();
    render(<AppFontStyleInput id="s" value={{ size: "", color: "", bold: "" }} defaults={{ ...defaults, bold: true }} onChange={onChange} />);
    expect(screen.getByTestId("s-bold")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("s-bold"));
    expect(onChange).toHaveBeenLastCalledWith({ size: "", color: "", bold: false });
  });
  it("raises a too-small size to the minimum on blur", () => {
    const onChange = vi.fn();
    render(<AppFontStyleInput id="s" value={{ size: 2, color: "" }} defaults={defaults} min={6} onChange={onChange} />);
    fireEvent.blur(screen.getByTestId("s-size"));
    expect(onChange).toHaveBeenLastCalledWith({ size: 6, color: "" });
  });
});

describe("HeaderFooterFields", () => {
  it("edits a text and its own style under the right keys", () => {
    const onChange = vi.fn();
    render(<HeaderFooterFields values={{ footerCenter: "Page {page}" }} defaults={defaults} onChange={onChange} />);
    expect(screen.getByLabelText("Center", { selector: "#opt-footerCenter" })).toHaveValue("Page {page}");
    fireEvent.change(document.getElementById("opt-headerLeft")!, { target: { value: "Acme" } });
    expect(onChange).toHaveBeenLastCalledWith({ headerLeft: "Acme" });
    fireEvent.change(screen.getByTestId("opt-footerRight-size"), { target: { value: "14" } });
    expect(onChange).toHaveBeenLastCalledWith({ footerRightSize: 14, footerRightColor: "", footerRightBold: "" });
    fireEvent.change(screen.getByTestId("opt-default-size"), { target: { value: "12" } });
    expect(onChange).toHaveBeenLastCalledWith({ fontSize: 12, colorHex: "#3f3f46", bold: false });
    fireEvent.click(screen.getByTestId("opt-default-bold"));
    expect(onChange).toHaveBeenLastCalledWith({ fontSize: "", colorHex: "#3f3f46", bold: true });
  });
});
