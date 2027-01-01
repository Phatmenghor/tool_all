// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FreeApiScreen from "./free-api-screen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/admin/tools/free-api" }));
vi.mock("@/redux/store", () => ({ useAppDispatch: () => vi.fn(), useAppSelector: () => [] }));
vi.mock("../services/free-api.service", () => ({ freeApiOrigin: "http://api.test", isFreeApiOnline: () => Promise.resolve(true) }));
vi.mock("./endpoint-list", () => ({
  default: ({ children }: { children?: React.ReactNode }) => <div data-testid="right-column">{children}</div>,
}));
vi.mock("./keys-panel", () => ({ default: () => <p>keys panel</p> }));

describe("embedded Free API screen", () => {
  it("changes tabs in place instead of leaving for the public page", async () => {
    const before = window.location.href;
    render(<FreeApiScreen tab="" embedded />);
    await userEvent.setup().click(screen.getByRole("link", { name: "My API Keys" }));
    expect(screen.getByText("keys panel")).toBeTruthy();
    expect(window.location.href).toBe(before);
    expect(push).not.toHaveBeenCalled();
  });

  it("puts the page's guide in the right column, and keeps it on the account tabs", async () => {
    render(
      <FreeApiScreen tab="" embedded>
        <p>page guide</p>
      </FreeApiScreen>,
    );
    expect(screen.getByTestId("right-column").textContent).toContain("page guide");
    await userEvent.setup().click(screen.getByRole("link", { name: "My API Keys" }));
    expect(screen.getByText("page guide")).toBeTruthy();
  });
});
