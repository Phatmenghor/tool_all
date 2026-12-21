import { describe, expect, it } from "vitest";
import { formatValue, indexDisplay } from "@/utils/common/common";
import { getFieldError } from "@/utils/common/get-field-error";

describe("common utils", () => {
  it("shows a placeholder for empty values", () => {
    expect(formatValue(null)).toBe("---");
    expect(formatValue("")).toBe("---");
    expect(formatValue(0)).toBe("0");
  });
  it("computes the row number across pages", () => {
    expect(indexDisplay(1, 10, 1)).toBe(1);
    expect(indexDisplay(3, 10, 4)).toBe(24);
    expect(indexDisplay()).toBe(1);
  });
  it("accepts only objects with a message as field errors", () => {
    expect(getFieldError(undefined)).toBeUndefined();
    expect(getFieldError("x")).toBeUndefined();
    expect(getFieldError({ message: "bad" })).toEqual({ message: "bad" });
  });
});
