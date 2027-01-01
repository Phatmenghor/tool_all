import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, it } from "vitest";
import ListResizer, { useListWidth } from "./list-resizer";

function Harness() {
  const { width, track } = useListWidth();
  return (
    <>
      <output>{track}</output>
      <ListResizer width={width} list={createRef<HTMLDivElement>()} label="Resize" />
    </>
  );
}

it("restores the saved width, resizes by keyboard within bounds and resets on double click", () => {
  window.localStorage.setItem("free-api-list-width", "400");
  render(<Harness />);
  const handle = screen.getByRole("separator", { name: "Resize" });
  expect(handle).toHaveAttribute("aria-valuenow", "400");
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(handle).toHaveAttribute("aria-valuenow", "416");
  expect(window.localStorage.getItem("free-api-list-width")).toBe("416");
  fireEvent.keyDown(handle, { key: "End" });
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(handle).toHaveAttribute("aria-valuenow", "576");
  fireEvent.doubleClick(handle);
  expect(handle).toHaveAttribute("aria-valuenow", "384");
  expect(window.localStorage.getItem("free-api-list-width")).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("24rem");
});
