import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/lib/upstream-proxy";

afterEach(() => vi.unstubAllGlobals());

describe("proxy", () => {
  it("forwards allowed headers only and relays the upstream response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("img", { status: 200, headers: { "content-type": "image/png", "x-secret": "no" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://app.test/media/p/m/id?size=sm", {
      headers: { authorization: "Bearer t", "x-evil": "1" },
    });
    const response = await proxy(request, "http://upstream:8390");

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("http://upstream:8390/media/p/m/id?size=sm");
    expect((options.headers as Headers).get("authorization")).toBe("Bearer t");
    expect((options.headers as Headers).get("x-evil")).toBeNull();
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("x-secret")).toBeNull();
  });

  it("answers 503 when the upstream is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    const response = await proxy(new NextRequest("http://app.test/api/v1/x"), "http://upstream");
    expect(response.status).toBe(503);
    expect((await response.json()).data.errorCode).toBe("SERVICE_UNAVAILABLE");
  });
});
