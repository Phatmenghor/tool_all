import { describe, expect, it } from "vitest";
import { changePasswordSchema, loginSchema, profileSchema } from "./auth-schema";

const messages = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.error?.issues.map((i) => i.message) ?? [];

describe("auth schemas", () => {
  it("validates login", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(messages(loginSchema.safeParse({ email: "", password: "" }))).toContain("validation.emailRequired");
    expect(messages(loginSchema.safeParse({ email: "bad", password: "x" }))).toContain("validation.emailInvalid");
  });

  it("validates profile phone numbers", () => {
    expect(profileSchema.safeParse({ displayName: "Ada", phoneNumber: "+855 12 345 678" }).success).toBe(true);
    expect(profileSchema.safeParse({ displayName: "Ada", phoneNumber: "abc" }).success).toBe(false);
    expect(profileSchema.safeParse({ displayName: "" }).success).toBe(false);
  });

  it("requires matching, different new passwords", () => {
    const base = { currentPassword: "oldpass", newPassword: "newpass1", confirmPassword: "newpass1" };
    expect(changePasswordSchema.safeParse(base).success).toBe(true);
    expect(messages(changePasswordSchema.safeParse({ ...base, confirmPassword: "other11" }))).toContain("validation.noMatch");
    expect(
      messages(changePasswordSchema.safeParse({ ...base, newPassword: "oldpass", confirmPassword: "oldpass" })),
    ).toContain("validation.differentPassword");
  });
});
