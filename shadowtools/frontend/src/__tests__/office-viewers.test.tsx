import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PageViewer, SlideViewer, SpreadsheetViewer, columnLetter } from "@/components/tools/office-viewers";
import type { SheetPreview } from "@/tools/office/office-preview";

const sheet = (name: string, rows: string[][], merges: SheetPreview["merges"] = []): SheetPreview => ({
  name,
  rows,
  cells: rows.map((r) => r.map((text) => ({ text }))),
  colWidths: rows[0]?.map(() => 64) ?? [],
  merges,
  truncatedRows: false,
  truncatedCols: false,
});

describe("columnLetter", () => {
  it("names columns like Excel", () => {
    expect([0, 25, 26, 27, 51, 52, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
  });
});

describe("SpreadsheetViewer", () => {
  it("shows the selected cell in the name box and value bar, spans merges and switches sheets", () => {
    render(
      <SpreadsheetViewer
        sheets={[
          sheet(
            "Budget",
            [
              ["Title", "", ""],
              ["Dept", "Budget", "Actual"],
            ],
            [{ row: 0, col: 0, rowSpan: 1, colSpan: 3 }],
          ),
          sheet("Notes", [["hello"]]),
        ]}
      />,
    );
    expect(screen.getByTestId("name-box").textContent).toBe("A1");
    expect(screen.getByTestId("value-bar").textContent).toBe("Title");
    const cell = (text: string) => screen.getAllByText(text).find((el) => el.tagName === "TD")!;
    expect(cell("Title").getAttribute("colspan")).toBe("3");
    fireEvent.click(cell("Actual"));
    expect(screen.getByTestId("name-box").textContent).toBe("C2");
    expect(screen.getByTestId("value-bar").textContent).toBe("Actual");
    fireEvent.click(screen.getByRole("tab", { name: "Notes" }));
    expect(screen.getByRole("tab", { name: "Notes" }).getAttribute("aria-selected")).toBe("true");
    expect(cell("hello")).toBeTruthy();
    expect(screen.getByTestId("name-box").textContent).toBe("A1");
  });
});

describe("SlideViewer", () => {
  const slides = [1, 2, 3].map((n) => ({ url: `blob:slide-${n}`, width: 1600, height: 900 }));
  it("moves between slides with the buttons, arrow keys and thumbnails", () => {
    render(<SlideViewer slides={slides} title="deck.pptx" />);
    const counter = () => screen.getByTestId("slide-counter").textContent;
    expect(counter()).toBe("Slide 1 of 3");
    expect(screen.getByRole("button", { name: "Previous slide" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(counter()).toBe("Slide 2 of 3");
    fireEvent.keyDown(screen.getByTestId("preview-deck"), { key: "ArrowRight" });
    expect(counter()).toBe("Slide 3 of 3");
    fireEvent.keyDown(screen.getByTestId("preview-deck"), { key: "ArrowRight" });
    expect(counter()).toBe("Slide 3 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Slide 1" }));
    expect(counter()).toBe("Slide 1 of 3");
    expect(screen.getByAltText("Slide 1").getAttribute("src")).toBe("blob:slide-1");
  });
});

describe("PageViewer", () => {
  it("shows every page and a page counter", () => {
    render(<PageViewer pages={[1, 2].map((n) => ({ url: `blob:page-${n}`, width: 850, height: 1100 }))} title="doc.docx" />);
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(screen.getByTestId("page-counter").textContent).toBe("Page 1 of 2");
  });
});
