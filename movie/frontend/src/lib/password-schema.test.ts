import { describe, expect, it } from "vitest";
import { passwordSchema } from "@/lib/password-schema";

describe("passwordSchema", () => {
  it("requires at least 6 characters", () => {
    expect(passwordSchema.safeParse("12345").success).toBe(false);
    expect(passwordSchema.safeParse("123456").success).toBe(true);
  });
  it("limits the encoded size to 72 bytes", () => {
    expect(passwordSchema.safeParse("a".repeat(72)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(73)).success).toBe(false);
    expect(passwordSchema.safeParse("ក".repeat(25)).success).toBe(false);
  });
});
