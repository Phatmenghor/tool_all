import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdSlot } from "@/components/site/ad-slot";

let mockUsage: { adsEnabled: boolean } | null = null;

vi.mock("@/redux/store", () => ({
  useAppSelector: () => mockUsage,
}));

describe("AdSlot", () => {
  it("stays hidden when ads are disabled or slotId is empty", () => {
    mockUsage = { adsEnabled: true };
    const { container, rerender } = render(<AdSlot enabled={false} slotId="slot-1" placement="header" />);
    expect(container.firstChild).toBeNull();
    rerender(<AdSlot enabled={true} slotId="   " placement="header" />);
    expect(container.firstChild).toBeNull();
  });

  it("hides ads for paid plans with adsEnabled=false", () => {
    mockUsage = { adsEnabled: false };
    const { container } = render(<AdSlot enabled={true} slotId="slot-pro" placement="sidebar" />);
    expect(container.firstChild).toBeNull();
  });

  it("renders accessible ad container for free/anonymous visitors when configured", () => {
    mockUsage = { adsEnabled: true };
    render(<AdSlot enabled={true} slotId="header-banner-1" placement="header" />);
    const aside = screen.getByRole("complementary", { name: "Sponsored placement" });
    expect(aside).toHaveAttribute("data-ad-slot", "header-banner-1");
    expect(aside).toHaveAttribute("data-ad-placement", "header");
  });
});
