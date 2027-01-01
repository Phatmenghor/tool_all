// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminPanel from "./admin-panel";

const policy = { ecommerce: true, max_keys: 5 };
const dispatch = () => ({ unwrap: () => Promise.resolve(policy) });
vi.mock("@/redux/store", () => ({ useAppDispatch: () => dispatch }));
vi.mock("@/redux/store/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), usePathname: () => "/admin/free-api" }));

vi.mock("./preview-modal", () => ({ default: ({ initial }: { initial: string }) => <p>preview:{initial}</p> }));

describe("Free API admin actions", () => {
  it("gives every setting view and edit, and a preview", async () => {
    const user = userEvent.setup();
    render(<AdminPanel />);
    expect(await screen.findAllByRole("button", { name: "Edit" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "View details" })).toHaveLength(2);
    const previews = screen.getAllByRole("button", { name: "Preview" });
    expect(previews).toHaveLength(3); // the header button and one per row
    await user.click(previews[1]);
    expect(screen.getByText("preview:get_api_v1_ecommerce_products")).toBeTruthy();
  });
});
