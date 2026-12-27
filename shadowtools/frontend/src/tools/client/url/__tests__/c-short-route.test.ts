import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/env", () => ({ getBackendApiUrl: () => "http://backend.test" }));
vi.mock("@/i18n/server", () => ({ getT: async () => ({ locale: "en", t: (k: string) => k }) }));

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/s/[code]/route";

const reply = (status: number, data: unknown) => vi.fn().mockResolvedValue({ status, json: async () => ({ data }) });
const ctx = (code: string) => ({ params: Promise.resolve({ code }) });
const get = (code: string) => GET(new NextRequest(`http://site.test/s/${code}`), ctx(code));
afterEach(() => vi.unstubAllGlobals());

describe("/s/[code]", () => {
  it("redirects with no-referrer, no-store and noindex, calling the backend resolve endpoint", async () => {
    const f = reply(200, { code: "abc123", url: "https://a.test/x?y=1", expiresAt: null });
    vi.stubGlobal("fetch", f);
    const r = await get("abc123");
    expect(f.mock.calls[0][0]).toBe("http://backend.test/api/v1/public/short-links/abc123/resolve");
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("https://a.test/x?y=1");
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("never follows a non-http destination", async () => {
    vi.stubGlobal("fetch", reply(200, { url: "javascript:alert(1)" }));
    expect((await get("abc123")).status).toBe(502);
  });

  it("password form for protected links, wrong password shows an error, correct one redirects with 303", async () => {
    vi.stubGlobal("fetch", reply(401, { errorCode: "PASSWORD_REQUIRED" }));
    const form = await get("abc123");
    expect(form.status).toBe(401);
    const html = await form.text();
    expect(html).toContain('type="password"');
    expect(html).toContain('method="post"');
    expect(form.headers.get("x-robots-tag")).toContain("noindex");
    const post = (pw: string) =>
      POST(new NextRequest("http://site.test/s/abc123", { method: "POST", body: new URLSearchParams({ password: pw }) }), ctx("abc123"));
    vi.stubGlobal("fetch", reply(401, { errorCode: "PASSWORD_INVALID" }));
    expect(await (await post("wrong-pass")).text()).toContain("shortLink.passwordWrong");
    const f = reply(200, { url: "https://a.test/secret" });
    vi.stubGlobal("fetch", f);
    const ok = await post("right-pass");
    expect(ok.status).toBe(303);
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ password: "right-pass" });
    expect(f.mock.calls[0][0]).not.toContain("right-pass");
  });

  it("clear pages for unknown, expired, limited and bad codes", async () => {
    vi.stubGlobal("fetch", reply(404, { errorCode: "LINK_NOT_FOUND" }));
    expect((await get("abc123")).status).toBe(404);
    vi.stubGlobal("fetch", reply(410, { errorCode: "LINK_EXPIRED" }));
    expect((await get("abc123")).status).toBe(410);
    vi.stubGlobal("fetch", reply(429, { errorCode: "RATE_LIMITED" }));
    expect((await get("abc123")).status).toBe(429);
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await get("a")).status).toBe(404);
    expect(f).not.toHaveBeenCalled();
  });

  it("escapes the code in the form action", async () => {
    vi.stubGlobal("fetch", reply(401, { errorCode: "PASSWORD_REQUIRED" }));
    expect(await (await get("abc_-123")).text()).toContain('action="/s/abc_-123"');
  });
});
