import { afterEach, describe, expect, it, vi } from "vitest";
import { authLoggingMiddleware, errorLoggingMiddleware, safePayload } from "../middleware";

const run = (mw: typeof authLoggingMiddleware, action: unknown) => {
  const next = vi.fn((a: unknown) => a);
  (mw as unknown as (api: unknown) => (n: typeof next) => (a: unknown) => unknown)({})(next)(action);
  expect(next).toHaveBeenCalledWith(action);
};

describe("redux logging middleware", () => {
  afterEach(() => vi.restoreAllMocks());

  it("never prints auth payload values, only field names", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    run(authLoggingMiddleware, { type: "auth/login/fulfilled", payload: { email: "a@b.c", password: "hunter2", accessToken: "tok-123" } });
    const printed = JSON.stringify(log.mock.calls);
    expect(printed).not.toMatch(/hunter2|tok-123|a@b\.c/);
    expect(printed).toContain("password");
  });

  it("masks secret fields in rejected payloads of other slices", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    run(errorLoggingMiddleware, { type: "users/create/rejected", payload: { message: "bad", refreshToken: "r-999" } });
    const printed = JSON.stringify(warn.mock.calls);
    expect(printed).not.toContain("r-999");
    expect(printed).toContain("bad");
  });

  it("safePayload handles empty and primitive auth payloads", () => {
    expect(safePayload("auth/x", undefined)).toBeUndefined();
    expect(safePayload("auth/x", "secret-string")).toBe("[REDACTED]");
    expect(safePayload("users/x", { token: "t", id: 1 })).toEqual({ token: "[REDACTED]", id: 1 });
  });
});
