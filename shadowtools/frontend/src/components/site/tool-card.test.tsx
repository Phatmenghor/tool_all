import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ToolCard } from "./tool-card";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/tools" }));
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ push }) }));

it("gives navigation and Favorite independent keyboard stops and actions", async () => {
  const user = userEvent.setup();
  render(
    <ToolCard
      tool={{
        id: "1",
        code: "sample",
        slug: "sample",
        name: "Sample tool",
        categorySlug: "samples",
        categoryName: "Samples",
        status: "READY",
        usable: true,
      }}
    />,
  );
  const link = screen.getByRole("link", { name: "Sample tool" });
  const favorite = screen.getByRole("button", { name: /favorite/i });
  expect(link).toHaveAttribute("href", "/sample");
  expect(link).not.toContainElement(favorite);

  await user.tab();
  expect(link).toHaveFocus();
  await user.tab();
  expect(favorite).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(push).toHaveBeenCalledWith(expect.stringContaining("next=%2Ftools"));
});

it("shows no category label, and keeps the full description reachable without inline code delimiters", () => {
  render(
    <ToolCard
      tool={{
        id: "2",
        code: "git-sample",
        slug: "git-sample",
        name: "Sample Git tool",
        categorySlug: "developer-tools",
        categoryName: "Developer Tools",
        subcategoryName: "Git Tools",
        shortDescription: "Read `name` and `date`.",
        status: "READY",
        usable: true,
      }}
    />,
  );
  expect(screen.queryByText(/Git Tools|Developer Tools/)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sample Git tool" })).toHaveAttribute("title", "Read name and date.");
  expect(screen.getByText("Read name and date.")).toBeVisible();
});
