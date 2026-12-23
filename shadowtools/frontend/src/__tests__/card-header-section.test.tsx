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
    customSelect: (
      <select aria-label="Role">
        <option>ALL</option>
      </select>
    ),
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

  it("controlled filtersOpen reports changes and shows the active count badge + one icon-only Clear", () => {
    const onOpen = vi.fn();
    const p = setup({ filtersOpen: true, onFiltersOpenChange: onOpen, activeFilterCount: 2 });
    expect(screen.getByTestId("filters-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("filters-panel")).toHaveAttribute("data-open", "true");
    fireEvent.click(screen.getByTestId("filters-toggle"));
    expect(onOpen).toHaveBeenCalledWith(false);
    const clear = screen.getByTestId("filters-clear");
    expect(clear).toHaveAccessibleName("Clear filters");
    expect(clear.textContent).toBe("");
    fireEvent.click(clear);
    expect(p.onClearFilters).toHaveBeenCalledTimes(1);
  });

  it("keeps four filters next to the search and puts the rest under More (wrapping on their own line)", () => {
    setup({
      customSelect: (
        <>
          <select aria-label="A" />
          <select aria-label="B" />
          <select aria-label="C" />
          <select aria-label="D" />
          <select aria-label="E" />
          <select aria-label="F" />
        </>
      ),
    });
    expect(screen.getAllByTestId("filter-inline")).toHaveLength(4);
    const extras = screen.getAllByTestId("filter-extra");
    expect(extras).toHaveLength(2);
    expect(extras[0]).toHaveClass("lg:hidden"); // closed: hidden on wide screens until More is opened
    expect(screen.getByTestId("filters-toggle")).toHaveTextContent("More (2)");
    expect(screen.getByTestId("filters-toggle")).not.toHaveClass("lg:hidden");
    fireEvent.click(screen.getByTestId("filters-toggle"));
    expect(screen.getAllByTestId("filter-extra")[0]).not.toHaveClass("lg:hidden");
  });

  it("with two filters or fewer the toggle is only for small screens", () => {
    setup({
      customSelect: (
        <>
          <select aria-label="A" />
          <select aria-label="B" />
        </>
      ),
    });
    expect(screen.queryAllByTestId("filter-extra")).toHaveLength(0);
    expect(screen.getByTestId("filters-toggle")).toHaveClass("lg:hidden");
  });

  it("opens by default when filters are already active", () => {
    setup({ activeFilterCount: 1 });
    expect(screen.getByTestId("filters-panel")).toHaveAttribute("data-open", "true");
  });

  it("no badge / reset / clear when no filter is active; no toggle without filters", () => {
    setup();
    expect(screen.queryByTestId("filters-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("filters-clear")).not.toBeInTheDocument();
  });

  it("without customSelect there is no filters toggle", () => {
    setup({ customSelect: undefined });
    expect(screen.queryByTestId("filters-toggle")).not.toBeInTheDocument();
  });

  it("puts the filters right after a bounded search on lg+ and matches h-10 height", () => {
    const { unmount } = render(
      <CardHeaderSection
        title="Users"
        searchValue="ann"
        onSearchChange={vi.fn()}
        buttonText="New"
        openModal={vi.fn()}
        customSelect={
          <select aria-label="Role">
            <option>ALL</option>
          </select>
        }
      />,
    );
    const form = screen.getByRole("search");
    expect(form).toHaveClass("flex-1", "lg:mr-auto", "lg:max-w-sm");
    expect(form.parentElement).toHaveClass("flex-wrap");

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
