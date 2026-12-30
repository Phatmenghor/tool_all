import { afterEach, describe, expect, it, vi } from "vitest";

describe("axios client logging", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("never logs credentials from request bodies, headers, URLs or responses", async () => {
    vi.stubEnv("NEXT_PUBLIC_NODE_ENV", "development");
    vi.resetModules();
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error"), vi.spyOn(console, "group")].map((s) =>
      s.mockImplementation(() => {}),
    );
    const { axiosClient } = await import("../index");
    axiosClient.defaults.adapter = async (config) => {
      if (String(config.url).includes("fail")) {
        const error = Object.assign(new Error("Request failed with Bearer abc.def.ghi"), {
          config,
          response: { status: 400, statusText: "Bad", data: { message: "bad", accessToken: "resp-secret-1" } },
        });
        throw error;
      }
      return {
        data: { data: { accessToken: "resp-secret-2", refreshToken: "resp-secret-3" } },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };

    await axiosClient.post(
      "/api/v1/auth/login?token=url-secret",
      { email: "u@example.com", password: "pw-secret" },
      { headers: { Authorization: "Bearer hdr-secret", Cookie: "sid=cookie-secret" } },
    );
    await axiosClient.post("/fail", { password: "pw-secret", otp: "otp-secret" }).catch(() => {});

    const printed = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    for (const secret of ["pw-secret", "hdr-secret", "cookie-secret", "url-secret", "resp-secret", "otp-secret", "abc.def.ghi"]) {
      expect(printed).not.toContain(secret);
    }
    expect(printed).toContain("password");
    expect(printed).toContain("/api/v1/auth/login");
  });
});
