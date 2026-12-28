import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KeyValueReport } from "../key-value-report";
import { formatColor, fromBytes } from "@/tools/client/color/core/space";

describe("KeyValueReport long values", () => {
  it("gives a long unspaced value (connection URI) a full-width copy block", () => {
    const uri = "postgresql://app_user:secret@db.internal:5432/orders";
    render(<KeyValueReport data={{ connectionUri: uri, host: "db.internal" }} />);
    const blocks = screen.getAllByTestId("copy-block");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].textContent).toBe(uri);
  });
});

describe("css color() output", () => {
  it("rounds 8-bit channels to five decimals (160/255, 82/255, 45/255)", () => {
    expect(formatColor(fromBytes(160, 82, 45), "css").text).toBe("color(srgb 0.62745 0.32157 0.17647)");
  });
});
