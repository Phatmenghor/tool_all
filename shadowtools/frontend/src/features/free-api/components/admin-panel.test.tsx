// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminPanel from "./admin-panel";

const policy = { ecommerce: true, requests_per_second: 50 };
const dispatch = () => ({ unwrap: () => Promise.resolve(policy) });
vi.mock("@/redux/store", () => ({ useAppDispatch: () => dispatch }));
vi.mock("@/redux/store/use-mobile", () => ({ useIsMobile: () => false }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, back: vi.fn() }), usePathname: () => "/admin/free-api" }));

describe("Free API admin actions", () => {
  it("gives every setting view and edit, and a preview", async () => {
    const user = userEvent.setup();
    render(<AdminPanel />);
    expect(await screen.findAllByRole("button", { name: "Edit" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "View details" })).toHaveLength(2);
    const previews = screen.getAllByRole("button", { name: "Preview" });
    expect(previews).toHaveLength(3); // the header button and one per row
    await user.click(previews[1]);
    expect(push).toHaveBeenCalledWith("/admin/tools/free-api?tab=playground&op=get_api_v1_ecommerce_products");
  });
});
