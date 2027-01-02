import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BarList, ChartCard } from "@/components/admin/charts";
import { niceScale, topRoundedBar } from "@/components/admin/charts/chart-utils";

describe("chart helpers", () => {
  it("rounds the axis to whole, readable steps", () => {
    expect(niceScale(0)).toEqual({ max: 4, step: 1 });
    expect(niceScale(3)).toEqual({ max: 3, step: 1 });
    expect(niceScale(37)).toEqual({ max: 40, step: 10 });
    expect(niceScale(130)).toEqual({ max: 150, step: 50 });
  });
  it("draws bars with only the top corners rounded", () => {
    expect(topRoundedBar(0, 0, 10, 0)).toBe("");
    expect(topRoundedBar(0, 10, 10, 20)).toMatch(/^M0,30V14Q0,10 4,10H6Q10,10 10,14V30Z$/);
  });
});

describe("ChartCard", () => {
  it("switches between the chart and an accessible table", () => {
    render(
      <ChartCard title="Jobs" table={{ columns: ["Day", "Jobs"], rows: [["Dec 1", 3]] }}>
        <div>the chart</div>
      </ChartCard>,
    );
    expect(screen.getByText("the chart")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Show as table/ }));
    expect(screen.getByRole("table")).toHaveTextContent("Dec 1");
    expect(screen.queryByText("the chart")).not.toBeInTheDocument();
  });
});

describe("BarList", () => {
  it("shows an empty state and the values", () => {
    const { rerender } = render(<BarList items={[]} emptyText="Nothing" />);
    expect(screen.getByText("Nothing")).toBeInTheDocument();
    rerender(<BarList items={[{ key: "a", label: "merge-pdf", value: 12 }]} />);
    expect(screen.getByText("merge-pdf")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });
});
