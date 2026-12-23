import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { RecordDetailModal } from "@/components/shared/common/row-detail";

describe("RecordDetailModal fields", () => {
  it("renders custom values, renames labels and moves fields to the end", () => {
    render(
      <RecordDetailModal
        title="Feedback details"
        onClose={() => {}}
        data={{
          toolName: "Merge PDF",
          rating: 5,
          adminNote: "Shipped in v2",
          message: "Please add drag",
          createdAt: "2026-12-10T09:00:00",
        }}
        fields={{
          render: { rating: (v) => <span data-testid="stars">{`${v} stars`}</span> },
          labels: { adminNote: "Note" },
          last: ["adminNote"],
        }}
      />,
    );
    expect(screen.getByTestId("stars")).toHaveTextContent("5 stars");
    expect(screen.queryByText("Admin Note")).not.toBeInTheDocument();
    const info = screen.getByText("Information").closest("section")!;
    const labels = within(info)
      .getAllByText(/^(Tool Name|Rating|Message|Note)$/)
      .map((e) => e.textContent);
    expect(labels[labels.length - 1]).toBe("Note");
    expect(within(info).getByText("Shipped in v2")).toBeInTheDocument();
  });
});
