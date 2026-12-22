import { describe, expect, it } from "vitest";
import { resolvePostLoginRedirect } from "./safe-redirect";

describe("resolvePostLoginRedirect", () => {
  it.each(["/movies/42?tab=comments#latest", "/watch/42", "/administrator"])(
    "returns public destination %s for either role",
    (next) => {
      expect(resolvePostLoginRedirect(next, true)).toBe(next);
      expect(resolvePostLoginRedirect(next, false)).toBe(next);
    },
  );

  it.each(["/admin", "/admin?tab=home", "/admin/users", "/movies/../admin/users"])(
    "restricts %s to admins",
    (next) => {
      expect(resolvePostLoginRedirect(next, true)).toBe(next);
      expect(resolvePostLoginRedirect(next, false)).toBe("/");
    },
  );

  it.each([
    null, "", "movies/42", "https://example.org", "//example.org",
    "/\\example.org", "/movies/\n42", "/admin/login", "/admin/login/?a=1#form",
  ])("uses the role default for %s", (next) => {
    expect(resolvePostLoginRedirect(next, true)).toBe("/admin");
    expect(resolvePostLoginRedirect(next, false)).toBe("/");
  });
});
