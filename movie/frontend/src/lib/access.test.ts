import { describe, expect, it } from "vitest";
import {
  canAccessAdmin,
  getInitials,
  isAdministrator,
  roleTextClass,
  statusTextClass,
} from "@/lib/access";

describe("access", () => {
  it("allows admins and editors, blocks disabled and unknown users", () => {
    expect(isAdministrator({ role: "ADMIN" })).toBe(true);
    expect(isAdministrator({ role: "ADMIN", enabled: false })).toBe(false);
    expect(canAccessAdmin({ role: "EDITOR" })).toBe(true);
    expect(canAccessAdmin({ role: "VIEWER" })).toBe(false);
    expect(canAccessAdmin(null)).toBe(false);
    expect(canAccessAdmin({ role: "EDITOR", enabled: false })).toBe(false);
  });

  it("maps statuses to text classes", () => {
    expect(statusTextClass("active")).toBe("text-success");
    expect(statusTextClass("PUBLISHED")).toBe("text-success");
    expect(statusTextClass("draft")).toBe("text-warning");
    expect(statusTextClass("FAILED")).toBe("text-destructive");
    expect(statusTextClass(undefined)).toBe("text-muted-foreground");
  });

  it("maps role access to a colour", () => {
    expect(roleTextClass(true)).toBe("text-primary");
    expect(roleTextClass(false)).toBe("text-success");
  });

  it("builds initials", () => {
    expect(getInitials("ada lovelace byron")).toBe("AL");
    expect(getInitials("  ")).toBe("?");
    expect(getInitials(null)).toBe("?");
  });
});
