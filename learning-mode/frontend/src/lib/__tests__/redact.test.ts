import { describe, expect, it } from "vitest";
import { describeBody, isSecretKey, redact, redactHeaders, redactText, REDACTED } from "../redact";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.c2lnbmF0dXJl";

describe("redact", () => {
  it("masks credential keys at any depth and keeps other values", () => {
    const out = redact({
      email: "a@b.c",
      password: "hunter2",
      nested: { refreshToken: "r1", accessToken: "a1", Authorization: "Bearer x", apiKey: "k", list: [{ otp: "123456" }] },
      cookie: "sid=1",
      name: "Ann",
    });
    expect(out).toEqual({
      email: "a@b.c",
      password: REDACTED,
      nested: { refreshToken: REDACTED, accessToken: REDACTED, Authorization: REDACTED, apiKey: REDACTED, list: [{ otp: REDACTED }] },
      cookie: REDACTED,
      name: "Ann",
    });
  });

  it("does not mutate its input", () => {
    const input = { password: "p" };
    redact(input);
    expect(input.password).toBe("p");
  });

  it("scrubs bearer tokens, JWTs and secret query values in text", () => {
    expect(redactText(`Bearer ${JWT}`)).toBe(`Bearer ${REDACTED}`);
    expect(redactText(`x ${JWT} y`)).toBe(`x ${REDACTED} y`);
    expect(redactText("/api/v1/x?page=2&token=abc&apiKey=zz")).toBe(`/api/v1/x?page=2&token=${REDACTED}&apiKey=${REDACTED}`);
  });

  it("scrubs secrets inside string values and error messages", () => {
    expect(redact({ note: `Bearer abc.def` })).toEqual({ note: `Bearer ${REDACTED}` });
    expect(redact(new Error(`failed with Bearer abc123`))).toEqual({ name: "Error", message: `failed with Bearer ${REDACTED}` });
  });

  it("masks headers including AxiosHeaders-like objects", () => {
    expect(redactHeaders({ "Content-Type": "application/json", Authorization: "Bearer a", Cookie: "s=1", "X-Request-ID": "r" })).toEqual({
      "Content-Type": "application/json",
      Authorization: REDACTED,
      Cookie: REDACTED,
      "X-Request-ID": "r",
    });
    expect(redactHeaders({ toJSON: () => ({ authorization: "Bearer q", Accept: "x" }) })).toEqual({ authorization: REDACTED, Accept: "x" });
  });

  it("bounds depth and array length", () => {
    const deep = { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } };
    expect(JSON.stringify(redact(deep))).toContain("[Truncated]");
    expect((redact(Array.from({ length: 50 }, (_, i) => i)) as unknown[]).length).toBe(21);
  });

  it("recognises secret key names without flagging ordinary ones", () => {
    for (const k of ["password", "newPassword", "token", "refresh_token", "client_secret", "Set-Cookie", "x-api-key", "code"]) {
      expect(isSecretKey(k)).toBe(true);
    }
    for (const k of ["email", "username", "title", "author", "status", "codec"]) expect(isSecretKey(k)).toBe(false);
  });

  it("describeBody exposes field names only", () => {
    expect(describeBody({ email: "a@b.c", password: "x" })).toEqual({ fields: ["email", "password"] });
    expect(describeBody(JSON.stringify({ token: "t" }))).toEqual({ fields: ["token"] });
    expect(describeBody("plain secret")).toBe("[text 12 chars]");
    expect(describeBody([1, 2])).toBe("[array 2 items]");
    expect(describeBody(undefined)).toBeUndefined();
  });
});
