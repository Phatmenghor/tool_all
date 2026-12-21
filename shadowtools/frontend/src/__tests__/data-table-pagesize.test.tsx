import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { createCrudSlice } from "@/redux/store/crud-factory";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const columns: any[] = [{ key: "name", label: "Name", render: (r: { name: string }) => <span>{r.name}</span> }];
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), name: `row-${i}` }));

function table(over: Record<string, unknown> = {}) {
  return (
    <DataTableWithPagination
      data={rows(5)}
      columns={columns}
      viewable={false}
      currentPage={1}
      totalPages={1}
      onPageChange={() => {}}
      getRowKey={(r: { id: string }) => r.id}
      {...over}
    />
  );
}

describe("DataTable page-size selector", () => {
  it("is hidden when total < 5", () => {
    render(table({ data: rows(4), totalElements: 4, onPageSizeChange: vi.fn() }));
    expect(screen.queryByTestId("page-size-select")).not.toBeInTheDocument();
  });

  it("is shown when total >= 5 and defaults to 15", () => {
    render(table({ totalElements: 5, onPageSizeChange: vi.fn() }));
    const select = screen.getByTestId("page-size-select") as HTMLSelectElement;
    expect(select.value).toBe("15");
    expect(Array.from(select.options).map((o) => Number(o.value))).toEqual([5, 10, 15, 25, 50, 100]);
  });

  it("needs onPageSizeChange to be shown", () => {
    render(table({ totalElements: 40 }));
    expect(screen.queryByTestId("page-size-select")).not.toBeInTheDocument();
  });

  it("calls onPageSizeChange with the chosen size", () => {
    const fn = vi.fn();
    render(table({ totalElements: 80, onPageSizeChange: fn }));
    fireEvent.change(screen.getByTestId("page-size-select"), { target: { value: "25" } });
    fireEvent.change(screen.getByTestId("page-size-select"), { target: { value: "50" } });
    expect(fn).toHaveBeenNthCalledWith(1, 25);
    expect(fn).toHaveBeenNthCalledWith(2, 50);
  });

  it("numbers the # column from the page size", () => {
    const { rerender } = render(table({ totalElements: 60, data: rows(3), currentPage: 2, pageSize: 25 }));
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("26");
    rerender(table({ totalElements: 60, data: rows(3), currentPage: 3, pageSize: 10 }));
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("21");
  });

  it("shows exactly pageSize skeleton rows while loading", () => {
    for (const n of [5, 15, 25]) {
      const { unmount } = render(table({ loading: true, pageSize: n }));
      expect(screen.getAllByTestId("skeleton-row")).toHaveLength(n);
      unmount();
    }
    const { unmount } = render(table({ loading: true }));
    expect(screen.getAllByTestId("skeleton-row")).toHaveLength(15);
    unmount();
  });
});

describe("crud slice page size", () => {
  const slice = createCrudSlice<{ id: string }, { search: string; pageNo: number; pageSize: number; role: string }>({
    name: "t",
    initialFilters: { search: "", pageNo: 1, pageSize: 15, role: "ALL" },
    thunks: { fetchAll: { pending: { type: "p" }, fulfilled: { type: "f" }, rejected: { type: "r" } } as never },
  });
  it("setPageSize changes the size and resets to page 1", () => {
    let st = slice.reducer(undefined, slice.actions.setPageNo(4));
    expect(st.filters.pageNo).toBe(4);
    st = slice.reducer(st, slice.actions.setPageSize(50));
    expect(st.filters).toMatchObject({ pageSize: 50, pageNo: 1 });
  });
  it("hydrateFilters restores a stored view over the defaults", () => {
    const st = slice.reducer(undefined, slice.actions.hydrateFilters({ search: "x", pageNo: 3, role: "ADMIN" }));
    expect(st.filters).toEqual({ search: "x", pageNo: 3, pageSize: 15, role: "ADMIN" });
  });
});
