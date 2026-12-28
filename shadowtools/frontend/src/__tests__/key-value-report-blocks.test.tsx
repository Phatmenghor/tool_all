import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KeyValueReport } from "@/components/tools/key-value-report";

describe("KeyValueReport long values", () => {
  it("shows keys and encoded blobs as full-width copy blocks", () => {
    render(<KeyValueReport data={{ privateKey: "-----BEGIN KEY-----\nabc", signature: "A".repeat(120) }} />);
    expect(screen.getAllByTestId("copy-block")).toHaveLength(2);
  });

  it("keeps a long sentence and a short value in their rows", () => {
    render(<KeyValueReport data={{ note: "Broken or obsolete. ".repeat(8), mac: "HMAC-SHA256" }} />);
    expect(screen.queryByTestId("copy-block")).toBeNull();
  });
});
