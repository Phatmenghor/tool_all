import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { apiInputNotice } from "../api/notices";

it("keeps the request-tool warnings to one closed line that opens to show both", () => {
  const { container } = render(<>{apiInputNotice({ detail: { tool: { slug: "graphql-request-tester" } } } as never)}</>);
  const details = container.querySelector("details")!;
  expect(details.open).toBe(false);
  expect(details.querySelector("summary")!.className).toContain("truncate");
  expect(details.querySelector("summary")!.textContent).toContain("straight to the target");
  expect(screen.getByText(/Handles secrets/).closest("details")).toBe(details);
});
