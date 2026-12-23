import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import middleware from "@/middleware";

const call = (path: string, cookies?: string) =>
  middleware(new NextRequest(`http://localhost:3000${path}`, cookies ? { headers: { cookie: cookies } } : undefined));

describe("route middleware", () => {
  it.each(["/admin", "/admin/tools", "/account", "/account/history"])(
    "redirects anonymous visitors from %s to login with a return path",
    (path) => {
      const res = call(path);
      expect(res.status).toBe(307);
      const loc = new URL(res.headers.get("location")!);
      expect(loc.pathname).toBe("/login");
      expect(loc.searchParams.get("next")).toBe(path);
    },
  );

  it("preserves query parameters in the login next URL", () => {
    const res = call("/admin/users?q=abc");
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.searchParams.get("next")).toBe("/admin/users?q=abc");
  });

  it.each(["/admin", "/account"])("lets users with st-auth-token through to %s", (path) => {
    expect(call(path, "st-auth-token=abc").headers.get("location")).toBeNull();
  });

  it.each(["/admin", "/account"])("lets users with only st-refresh-token through to %s", (path) => {
    expect(call(path, "st-refresh-token=ref").headers.get("location")).toBeNull();
  });

  it.each(["/", "/tools", "/merge-pdf", "/categories", "/login"])("keeps %s public", (path) => {
    expect(call(path).headers.get("location")).toBeNull();
  });

  it("does not treat lookalike paths as protected", () => {
    expect(call("/administrator").headers.get("location")).toBeNull();
    expect(call("/accounting").headers.get("location")).toBeNull();
  });
});
