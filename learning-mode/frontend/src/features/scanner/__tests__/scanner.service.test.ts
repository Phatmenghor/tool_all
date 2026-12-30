/* Scanner client: request bodies, success unwrapping and error code mapping. */
import { describe, expect, it, vi, beforeEach } from "vitest";

const post = vi.fn();
// A plain wrapper (not the spy itself) so a rejected call is not tracked as an unhandled rejection.
let fail: unknown = null;
vi.mock("@/utils/axios", () => ({
  axiosClient: { post: (...a: unknown[]) => (fail ? Promise.reject(fail) : post(...a)) },
}));

import { ScanError, scanDns, scanHttp, scanTls, toScanFailure } from "../scanner.service";

describe("scanner service", () => {
  beforeEach(() => {
    post.mockReset();
    fail = null;
  });

  it("posts a body and returns data", async () => {
    post.mockResolvedValue({ data: { data: { outcome: "OK", status: 200 } } });
    const r = await scanHttp({ url: "https://example.com/" });
    expect(post).toHaveBeenCalledWith("/api/v1/public/scan/http", { url: "https://example.com/" });
    expect(r.status).toBe(200);
  });

  it("uses the tls and dns endpoints", async () => {
    post.mockResolvedValue({ data: { data: {} } });
    await scanTls({ host: "example.com" });
    await scanDns({ name: "example.com" });
    expect(post.mock.calls.map((c) => c[0])).toEqual(["/api/v1/public/scan/tls", "/api/v1/public/scan/dns"]);
  });

  it("maps TARGET_NOT_ALLOWED with its reason", async () => {
    post.mockImplementation(() =>
      Promise.reject({
        response: {
          status: 403,
          data: { message: "Target not allowed", data: { errorCode: "TARGET_NOT_ALLOWED", details: { reason: "ADDRESS_BLOCKED" } } },
        },
      }),
    );
    const err = await scanHttp({ url: "http://127.0.0.1/" }).catch((e) => e);
    expect(err).toBeInstanceOf(ScanError);
    expect(err.failure).toMatchObject({ code: "TARGET_NOT_ALLOWED", status: 403, reason: "ADDRESS_BLOCKED" });
  });

  it("maps network errors", () => {
    expect(toScanFailure({ code: "ERR_NETWORK", message: "Network Error" }).code).toBe("NETWORK");
  });
});
