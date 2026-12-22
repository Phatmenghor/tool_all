import { fetchPublicCategories } from "@/features/categories";
import { fetchPublicMovieById } from "@/features/movies";
import { axiosClient } from "@/utils/axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getBackendApiUrl, getMediaMiddlewareUrl } from "@/config/env";
import { isUuid } from "@/lib/uuid";

const movieId = "beef1234-0000-4000-8000-123456789abc";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("catalog client", () => {
  it("accepts canonical UUIDs and rejects invalid route segments", () => {
    expect(isUuid(movieId.toUpperCase())).toBe(true);
    expect(isUuid("7")).toBe(false);
    expect(isUuid(movieId + "/extra")).toBe(false);
  });

  it("reads service urls from the environment with local defaults", () => {
    expect(getBackendApiUrl()).toBe("http://127.0.0.1:8081");
    vi.stubEnv("BACKEND_API_URL", "http://api:1");
    vi.stubEnv("MEDIA_MIDDLEWARE_URL", "http://media:2");
    expect(getBackendApiUrl()).toBe("http://api:1");
    expect(getMediaMiddlewareUrl()).toBe("http://media:2");
  });

  it("unwraps a movie response", async () => {
    const get = vi.spyOn(axiosClient, "get").mockResolvedValue({ data: { data: { id: movieId } } });
    expect(await fetchPublicMovieById(movieId)).toEqual({ id: movieId });
    expect(get).toHaveBeenCalledWith("/api/v1/movies/" + movieId, { timeout: 5000 });
  });

  it("collects every public category page", async () => {
    const post = vi.spyOn(axiosClient, "post")
      .mockResolvedValueOnce({ data: { data: { content: [1], hasNext: true } } })
      .mockResolvedValueOnce({ data: { data: { content: [2], hasNext: false } } });
    expect(await fetchPublicCategories()).toEqual([1, 2]);
    expect(post.mock.calls).toEqual([1, 2].map(pageNo => [
      "/api/v1/categories/all", { pageNo, pageSize: 100 }, { timeout: 5000 },
    ]));
  });

  it("propagates a failed response", async () => {
    vi.spyOn(axiosClient, "get").mockRejectedValue(new Error("500"));
    await expect(fetchPublicMovieById(movieId)).rejects.toThrow("500");
  });
});
