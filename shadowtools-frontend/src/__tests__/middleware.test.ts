import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import middleware from "@/middleware";

const call = (path: string, token?: string) =>
  middleware(new NextRequest(`http://localhost:3000${path}`, token ? { headers: { cookie: `st-auth-token=${token}` } } : undefined));

describe("route middleware", () => {
  it.each(["/admin", "/admin/tools", "/account", "/account/history"])("redirects anonymous visitors from %s to login with a return path", (path) => {
    const res = call(path);
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("next")).toBe(path);
  });

  it.each(["/admin", "/account/settings"])("lets signed-in users through to %s", (path) => {
    expect(call(path, "abc").headers.get("location")).toBeNull();
  });

  it.each(["/", "/tools", "/tools/pdf-tools/merge-pdf", "/categories/pdf-tools", "/pricing", "/blog", "/login", "/search"])("keeps %s public", (path) => {
    expect(call(path).headers.get("location")).toBeNull();
  });

  it("does not treat lookalike paths as protected", () => {
    expect(call("/administrator").headers.get("location")).toBeNull();
    expect(call("/accounting").headers.get("location")).toBeNull();
  });
});
