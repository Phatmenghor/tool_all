import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const back = vi.fn();
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ back, push: vi.fn(), replace: vi.fn() }) }));

import { AppStatusPage, type StatusPageVariant } from "@/components/custom/app-status-page";
import { ErrorState } from "@/components/site/error-state";
import { EmptyState } from "@/components/site/empty-state";

describe("AppStatusPage / ErrorState", () => {
  it.each<[StatusPageVariant, string, string]>([
    ["notFound", "404", "We can't find that page"],
    ["error", "500", "Oops, something went wrong"],
    ["maintenance", "503", "We're down for scheduled maintenance"],
    ["forbidden", "403", "This area is private"],
    ["unauthorized", "401", "Sign in required"],
    ["offline", "OFFLINE", "You're offline"],
    ["rateLimited", "429", "Too many requests"],
  ])("renders %s variant with code %s and accessible heading", (variant, code, heading) => {
    render(<ErrorState variant={variant} />);
    expect(screen.getByTestId("app-status-page")).toHaveAttribute("data-variant", variant);
    expect(screen.getByTestId("status-code")).toHaveTextContent(code);
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("shows admin Dashboard link and admin quick navigation when area is admin", () => {
    render(<AppStatusPage variant="notFound" area="admin" />);
    const dashLinks = screen.getAllByRole("link", { name: /Dashboard/i });
    expect(dashLinks[0]).toHaveAttribute("href", "/admin");
    expect(screen.getByRole("link", { name: /Users/i })).toHaveAttribute("href", "/admin/users");
    expect(screen.getByRole("link", { name: /Tool category/i })).toHaveAttribute("href", "/admin/tools");
  });

  it("renders error digest reference and calls onRetry", () => {
    const onRetry = vi.fn();
    render(<AppStatusPage variant="error" digest="abc-123" onRetry={onRetry} />);
    expect(screen.getByTestId("error-digest")).toHaveTextContent("abc-123");
    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("supports custom maintenance message", () => {
    render(<ErrorState variant="maintenance" description="Upgrading database cluster until 09:00." />);
    expect(screen.getByText("Upgrading database cluster until 09:00.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Check again/i })).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it.each(["default", "search", "error", "offline"] as const)("renders %s variant", (variant) => {
    render(<EmptyState variant={variant} title={`Empty ${variant}`} description="Details" />);
    expect(screen.getByTestId("empty-state")).toHaveAttribute("data-variant", variant);
    expect(screen.getByText(`Empty ${variant}`)).toBeInTheDocument();
  });

  it("renders retry action when onRetry is provided", () => {
    const onRetry = vi.fn();
    render(<EmptyState variant="error" title="Could not load" onRetry={onRetry} retryLabel="Try again" />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
