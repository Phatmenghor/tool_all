import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdSlot } from "@/components/site/ad-slot";

describe("AdSlot", () => {
  it("stays hidden when ads are disabled or slotId is empty", () => {
    const { container, rerender } = render(<AdSlot enabled={false} slotId="slot-1" placement="header" />);
    expect(container.firstChild).toBeNull();
    rerender(<AdSlot enabled={true} slotId="   " placement="header" />);
    expect(container.firstChild).toBeNull();
  });

  it("renders accessible ad container for every visitor when configured", () => {
    render(<AdSlot enabled={true} slotId="header-banner-1" placement="header" />);
    const aside = screen.getByRole("complementary", { name: "Sponsored placement" });
    expect(aside).toHaveAttribute("data-ad-slot", "header-banner-1");
    expect(aside).toHaveAttribute("data-ad-placement", "header");
  });
});
