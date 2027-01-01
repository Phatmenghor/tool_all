// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PreviewModal from "./preview-modal";

vi.mock("./endpoint-sidebar", () => ({ default: () => <nav>endpoints</nav> }));
vi.mock("./playground-panel", () => ({ default: ({ op }: { op: { path: string } }) => <p>{op.path}</p> }));

describe("Free API admin preview", () => {
  it("shows the users' playground and opens the public page for the same call", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<PreviewModal initial="get_api_v1_ecommerce_products" onClose={() => {}} />);
    expect(screen.getByText("/api/v1/ecommerce/products")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Open public" }));
    expect(open).toHaveBeenCalledWith("/free-api/playground?op=get_api_v1_ecommerce_products", "_blank", "noopener,noreferrer");
  });
});
