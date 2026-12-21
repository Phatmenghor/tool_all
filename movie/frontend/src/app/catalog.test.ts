import { afterEach, describe, expect, it, vi } from "vitest";
import { backend, get, mediaMiddleware } from "./catalog";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("catalog client", () => {
  it("reads service urls from the environment with local defaults", () => {
    expect(backend()).toBe("http://127.0.0.1:8081");
    vi.stubEnv("BACKEND_API_URL", "http://api:1");
    vi.stubEnv("MEDIA_MIDDLEWARE_URL", "http://media:2");
    expect(backend()).toBe("http://api:1");
    expect(mediaMiddleware()).toBe("http://media:2");
  });

  it("unwraps the data envelope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [1, 2] }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await get<number[]>("/movies")).toEqual([1, 2]);
    expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:8081/api/v1/movies");
  });

  it("throws on a failed response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    await expect(get("/movies")).rejects.toThrow("500");
  });
});
