import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TableView } from "../table-view";
import { TreeView } from "../tree-view";

describe("viewer text", () => {
  it("shows a string value as JSON writes it (quotes and line breaks escaped)", () => {
    render(<TreeView value={{ note: 'a\nsay "hi"' }} />);
    expect(screen.getByText('"a\\nsay \\"hi\\""')).toBeInTheDocument();
  });

  it("says in words that only the first rows are shown", () => {
    render(<TableView data={{ columns: ["n"], rows: [{ n: "1" }, { n: "2" }], truncated: true }} />);
    expect(screen.getByText(/first 2 of 2\+ rows|toolAssist\.showingFirstRows/)).toBeInTheDocument();
  });
});
