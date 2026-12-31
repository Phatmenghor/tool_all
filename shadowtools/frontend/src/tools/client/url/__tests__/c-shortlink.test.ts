/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Opts } from "../../shared/opts";

const api = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), delete: vi.fn() }));
vi.mock("@/utils/axios", () => ({ axiosClient: api }));

import { codeOf } from "../core/c-shortlink-api";
import { shortlinkTools } from "../tools/shortlink";

const run = async (slug: string, options: Record<string, unknown>, input: string) =>
  (await shortlinkTools[slug].run(new Opts(options), input)) as unknown as Record<string, any>;
const link = {
  url: "https://a.test/",
  ok: true,
  code: "abc123",
  shortUrl: "https://t.test/s/abc123",
  expiresAt: null,
  passwordProtected: false,
  manageToken: "tok-1",
  error: null,
};
const managed = {
  code: "abc123",
  shortUrl: "https://t.test/s/abc123",
  url: "https://a.test/",
  createdAt: "2026-01-01T00:00:00Z",
  expiresAt: "2026-01-02T00:00:00Z",
  expired: true,
  passwordProtected: false,
  totalClicks: 5,
  clicksLast30Days: 3,
  daily: [
    { day: "2026-01-01", count: 3 },
    { day: "2026-01-02", count: 2 },
  ],
};
const apiError = (status: number, errorCode: string) =>
  Object.assign(new Error("x"), { response: { status, data: { data: { errorCode } } } });

beforeEach(() => {
  api.post.mockReset();
  api.get.mockReset();
  api.delete.mockReset();
});

describe("short link tools", () => {
  it("has 10 sensitive-or-public tools; token and password tools are sensitive", () => {
    expect(Object.keys(shortlinkTools)).toHaveLength(10);
    for (const s of ["url-shortener", "password-protected-short-url-generator", "short-url-management", "short-url-click-analytics"])
      expect(shortlinkTools[s].sensitive).toBe(true);
  });

  it("creates a link and returns the one-time manage token", async () => {
    api.post.mockResolvedValue({ data: { data: { links: [link], created: 1, failed: 0 } } });
    const r = await run("url-shortener", {}, "https://a.test/");
    expect(api.post.mock.calls[0]).toEqual(["/api/v1/public/short-links", { url: "https://a.test/" }]);
    expect(r.links[0].manageToken).toBe("tok-1");
    expect(r.important).toContain("only once");
  });

  it("custom alias, password and expiry go into the body, never into the address", async () => {
    api.post.mockResolvedValue({ data: { data: { links: [link], created: 1, failed: 0 } } });
    await run("custom-short-url-generator", { alias: "spring-sale" }, "https://a.test/");
    await run("password-protected-short-url-generator", { password: "correct-horse" }, "https://a.test/");
    await run("temporary-short-url-generator", { expiresInMinutes: 90 }, "https://a.test/");
    expect(api.post.mock.calls.map((c) => c[1])).toEqual([
      { url: "https://a.test/", alias: "spring-sale" },
      { url: "https://a.test/", password: "correct-horse" },
      { url: "https://a.test/", expiresInMinutes: 90 },
    ]);
    expect(api.post.mock.calls.every((c) => c[0] === "/api/v1/public/short-links")).toBe(true);
    await expect(run("password-protected-short-url-generator", { password: "abc" }, "https://a.test/")).rejects.toThrow();
    await expect(run("custom-short-url-generator", {}, "https://a.test/")).rejects.toThrow();
    await expect(run("expiring-short-url-generator", { expiresAt: "2001-01-01T00:00" }, "https://a.test/")).rejects.toThrow();
  });

  it("expiring link converts the date to minutes", async () => {
    api.post.mockResolvedValue({ data: { data: { links: [link], created: 1, failed: 0 } } });
    await run("expiring-short-url-generator", { expiresAt: new Date(Date.now() + 3_600_000 * 2).toISOString() }, "https://a.test/");
    const m = api.post.mock.calls[0][1].expiresInMinutes;
    expect(m).toBeGreaterThanOrEqual(119);
    expect(m).toBeLessThanOrEqual(121);
  });

  it("bulk: at most 25, failures are listed per item", async () => {
    await expect(run("bulk-url-shortener", {}, Array.from({ length: 26 }, (_, i) => `https://a${i}.test/`).join("\n"))).rejects.toThrow();
    api.post.mockResolvedValue({
      data: {
        data: {
          links: [link, { ...link, ok: false, code: null, shortUrl: null, manageToken: null, error: "INVALID_TARGET" }],
          created: 1,
          failed: 1,
        },
      },
    });
    const r = await run("bulk-url-shortener", {}, "https://a.test/\nbad");
    expect(api.post.mock.calls[0][1]).toEqual({ urls: ["https://a.test/", "bad"] });
    expect(r.failed).toBe(1);
  });

  it("API errors become readable messages", async () => {
    api.post.mockRejectedValue(apiError(409, "ALIAS_TAKEN"));
    await expect(run("custom-short-url-generator", { alias: "taken" }, "https://a.test/")).rejects.toThrow(/already used/);
    api.post.mockRejectedValue(apiError(429, "RATE_LIMITED"));
    await expect(run("url-shortener", {}, "https://a.test/")).rejects.toThrow(/30 new links/);
  });

  it("alias validator", async () => {
    api.get.mockResolvedValue({ data: { data: { alias: "admin", available: false, reason: "RESERVED" } } });
    const r = await run("short-url-alias-validator", {}, "admin");
    expect(api.get.mock.calls[0][0]).toBe("/api/v1/public/short-links/alias/admin");
    expect(r.meaning).toContain("reserved");
  });

  it("management sends the token only as a header and never deletes without confirmation", async () => {
    api.get.mockResolvedValue({ data: { data: managed } });
    const r = await run("short-url-management", { manageToken: "tok-1" }, "https://t.test/s/abc123");
    expect(api.get.mock.calls[0][0]).toBe("/api/v1/public/short-links/abc123/manage");
    expect(api.get.mock.calls[0][0]).not.toContain("tok-1");
    expect(api.get.mock.calls[0][1]).toEqual({ headers: { "X-Manage-Token": "tok-1" } });
    expect(JSON.stringify(r)).not.toContain("tok-1");
    await expect(run("short-url-management", { manageToken: "tok-1", delete: true }, "abc123")).rejects.toThrow(/confirm/);
    expect(api.delete).not.toHaveBeenCalled();
    api.delete.mockResolvedValue({ data: { data: { code: "abc123", deleted: true } } });
    expect((await run("short-url-management", { manageToken: "tok-1", delete: true, confirmDelete: true }, "abc123")).deleted).toBe(true);
    api.get.mockRejectedValue(apiError(403, "MANAGE_TOKEN_INVALID"));
    await expect(run("short-url-management", { manageToken: "bad" }, "abc123")).rejects.toThrow(/token/);
    await expect(run("short-url-management", {}, "abc123")).rejects.toThrow();
  });

  it("analytics and expiration read the manage endpoint, not resolve", async () => {
    api.get.mockResolvedValue({ data: { data: managed } });
    const a = await run("short-url-click-analytics", { manageToken: "t" }, "abc123");
    expect(a.busiestDay).toEqual({ day: "2026-01-01", count: 3 });
    const e = await run("short-url-expiration-checker", { manageToken: "t" }, "abc123");
    expect(e.expired).toBe(true);
    expect(e.timeLeft).toBe("expired");
    expect(api.get.mock.calls.every((c) => String(c[0]).endsWith("/manage"))).toBe(true);
  });

  it("codeOf", () => {
    expect(codeOf("https://x.test/s/abc123")).toBe("abc123");
    expect(codeOf("abc123")).toBe("abc123");
    expect(codeOf("https://x.test/s/abc123?x=1")).toBe("abc123");
    expect(codeOf("a b")).toBeNull();
    expect(codeOf("ab")).toBeNull();
  });
});
