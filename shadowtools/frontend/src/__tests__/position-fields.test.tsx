import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { PositionFields } from "@/components/tools/pdf/position-fields";

function Host() {
  const [o, setO] = useState({ x: 5, y: 0 });
  return (
    <>
      <PositionFields x={o.x} y={o.y} onChange={setO} />
      <button onClick={() => setO({ x: 12, y: -3 })}>drag</button>
    </>
  );
}

describe("PositionFields", () => {
  it("lets the box be cleared and retyped", () => {
    render(<Host />);
    const x = screen.getByLabelText("Across (%)") as HTMLInputElement;
    expect(x.value).toBe("5");
    fireEvent.change(x, { target: { value: "" } });
    expect(x.value).toBe("");
    fireEvent.change(x, { target: { value: "-" } });
    fireEvent.change(x, { target: { value: "-7" } });
    expect(x.value).toBe("-7");
    fireEvent.blur(x);
    expect(x.value).toBe("-7");
  });
  it("shows 0 again after leaving an empty box, and follows a drag", () => {
    render(<Host />);
    const x = screen.getByLabelText("Across (%)") as HTMLInputElement;
    fireEvent.change(x, { target: { value: "" } });
    fireEvent.blur(x);
    expect(x.value).toBe("0");
    fireEvent.click(screen.getByText("drag"));
    expect(x.value).toBe("12");
    expect((screen.getByLabelText("Down (%)") as HTMLInputElement).value).toBe("-3");
  });
});
