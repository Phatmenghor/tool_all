import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PdfPasswordCard } from "@/components/tools/pdf/pdf-password-card";

function setup(props: Partial<React.ComponentProps<typeof PdfPasswordCard>> = {}) {
  const onUnlock = vi.fn();
  const onChange = vi.fn();
  render(<PdfPasswordCard id="f1" fileName="locked.pdf" value="" onChange={onChange} onUnlock={onUnlock} {...props} />);
  return { onUnlock, onChange };
}

describe("PdfPasswordCard", () => {
  it("asks for the password and keeps Unlock off until something is typed", () => {
    const { onChange } = setup();
    expect(screen.getByText("Password protected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /unlock/i })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/locked\.pdf/), { target: { value: "abc" } });
    expect(onChange).toHaveBeenCalledWith("abc");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("unlocks on Enter and can show the password", () => {
    const { onUnlock } = setup({ value: "secret" });
    const input = screen.getByLabelText(/locked\.pdf/);
    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    fireEvent.submit(input.closest("form")!);
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it("shows a clear wrong-password message tied to the box", () => {
    setup({ value: "nope", wrong: true });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/didn't work/i);
    expect(alert).toHaveTextContent(/Caps Lock/);
    const input = screen.getByLabelText(/locked\.pdf/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "f1-pw-error");
  });

  it("hides the message while a new try is running", () => {
    setup({ value: "nope", wrong: true, unlocking: true });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
