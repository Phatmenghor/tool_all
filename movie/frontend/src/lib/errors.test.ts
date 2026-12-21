import { describe, expect, it } from "vitest";
import { GENERIC_MESSAGE, NETWORK_MESSAGE, getErrorMessage } from "@/lib/errors";

const http = (status: number, message?: string) => ({
  response: { status, data: { message } },
});

describe("getErrorMessage", () => {
  it("passes friendly strings through and hides technical ones", () => {
    expect(getErrorMessage("Wrong password")).toBe("Wrong password");
    expect(getErrorMessage("NullPointerException at x")).toBe(GENERIC_MESSAGE);
  });

  it("trusts a readable server message on client errors", () => {
    expect(getErrorMessage(http(400, "Email already used"))).toBe("Email already used");
  });

  it("falls back to the status text on server crashes", () => {
    expect(getErrorMessage(http(500, "Server said no"))).toMatch(/our side/);
    expect(getErrorMessage(http(403))).toMatch(/permission/);
  });

  it("rejects technical server messages", () => {
    expect(getErrorMessage(http(400, "Hibernate failure"))).toMatch(/request/);
  });

  it("detects network failures and timeouts", () => {
    expect(getErrorMessage({ code: "ERR_NETWORK" })).toBe(NETWORK_MESSAGE);
    expect(getErrorMessage({ message: "Failed to fetch" })).toBe(NETWORK_MESSAGE);
    expect(getErrorMessage({ code: "ECONNABORTED" })).toMatch(/too long/);
  });

  it("uses the supplied fallback or the generic message", () => {
    expect(getErrorMessage(undefined, "custom")).toBe("custom");
    expect(getErrorMessage(null)).toBe(GENERIC_MESSAGE);
  });
});
