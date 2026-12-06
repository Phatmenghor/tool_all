import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/redux/store/use-mobile", () => ({ useIsMobile: () => false }));

import { CardHeaderSection } from "@/components/layout/card-header-section";

function setup(over: Record<string, unknown> = {}) {
  const props = {
    title: "Users",
    searchValue: "ann",
    onSearchChange: vi.fn(),
    onSearchSubmit: vi.fn(),
    buttonText: "New",
    openModal: vi.fn(),
    customSelect: <select aria-label="Role"><option>ALL</option></select>,
    activeFilterCount: 0,
    onClearFilters: vi.fn(),
    ...over,
  };
  render(<CardHeaderSection {...props} />);
  return props;
}

describe("CardHeaderSection", () => {
  it("does not render a separate search submit button", () => {
    setup();
    expect(screen.queryByTestId("search-submit")).not.toBeInTheDocument();
  });

  it("Enter submits the search form", () => {
    const p = setup();
    fireEvent.submit(screen.getByRole("search"));
    expect(p.onSearchSubmit).toHaveBeenCalledWith("ann");
  });

  it("typing calls onSearchChange without submitting", () => {
    const p = setup();
    fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "anna" } });
    expect(p.onSearchChange).toHaveBeenCalled();
    expect(p.onSearchSubmit).not.toHaveBeenCalled();
  });

  it("clear (x) empties the search and commits it", () => {
    const p = setup();
    fireEvent.click(screen.getByTestId("search-clear"));
    expect((p.onSearchChange as ReturnType<typeof vi.fn>).mock.calls[0][0].target.value).toBe("");
    expect(p.onSearchSubmit).toHaveBeenCalledWith("");
  });

  it("no clear button when the search is empty", () => {
    setup({ searchValue: "" });
    expect(screen.queryByTestId("search-clear")).not.toBeInTheDocument();
  });

  it("title and New button share the top row; New opens the modal", () => {
    const p = setup();
    const row = screen.getByText("Users").closest("div")!.parentElement!;
    expect(row).toHaveClass("justify-between");
    expect(row).toContainElement(screen.getByTestId("new-button"));
    expect(screen.getByTestId("new-button")).toHaveClass("px-5", "h-10", "shrink-0");
    fireEvent.click(screen.getByTestId("new-button"));
    expect(p.openModal).toHaveBeenCalled();
  });

  it("filters toggle expands / collapses the panel (uncontrolled)", () => {
    setup();
    const toggle = screen.getByTestId("filters-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("filters-panel")).toHaveAttribute("data-open", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("filters-panel")).toHaveAttribute("data-open", "true");
  });

  it("controlled filtersOpen reports changes and shows the active count badge + Reset / Clear filters", () => {
    const onOpen = vi.fn();
    const p = setup({ filtersOpen: true, onFiltersOpenChange: onOpen, activeFilterCount: 2 });
    expect(screen.getByTestId("filters-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("filters-panel")).toHaveAttribute("data-open", "true");
    fireEvent.click(screen.getByTestId("filters-toggle"));
    expect(onOpen).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByTestId("filters-reset"));
    fireEvent.click(screen.getByTestId("filters-clear"));
    expect(p.onClearFilters).toHaveBeenCalledTimes(2);
  });

  it("opens by default when filters are already active", () => {
    setup({ activeFilterCount: 1 });
    expect(screen.getByTestId("filters-panel")).toHaveAttribute("data-open", "true");
  });

  it("no badge / reset / clear when no filter is active; no toggle without filters", () => {
    setup();
    expect(screen.queryByTestId("filters-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("filters-reset")).not.toBeInTheDocument();
    expect(screen.queryByTestId("filters-clear")).not.toBeInTheDocument();
  });

  it("without customSelect there is no filters toggle", () => {
    setup({ customSelect: undefined });
    expect(screen.queryByTestId("filters-toggle")).not.toBeInTheDocument();
  });

  it("places filters right-aligned next to left-pinned bounded search on lg+ and matches h-10 height", () => {
    const { unmount } = render(
      <CardHeaderSection
        title="Users"
        searchValue="ann"
        onSearchChange={vi.fn()}
        buttonText="New"
        openModal={vi.fn()}
        customSelect={<select aria-label="Role"><option>ALL</option></select>}
      />
    );
    const form = screen.getByRole("search");
    expect(form).toHaveClass("flex-1", "lg:mr-auto", "lg:max-w-xs");
    expect(form.parentElement).toHaveClass("lg:justify-end");

    const searchInput = screen.getByPlaceholderText("Search...");
    expect(searchInput).toHaveClass("h-10");

    const newBtn = screen.getByTestId("new-button");
    expect(newBtn).toHaveClass("h-10", "py-0");

    const panel = screen.getByTestId("filters-panel");
    expect(panel).toHaveClass("lg:contents");

    unmount();
    setup({ customSelect: undefined });
    expect(screen.getByRole("search")).toHaveClass("lg:max-w-md");
  });
});
