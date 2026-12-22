import { describe, expect, it, vi } from "vitest";
import * as movies from "@/features/movies";
import * as comments from "@/features/comments";
import * as providers from "@/features/providers";
import { classificationSchema } from "@/features/shared/classification";

const clients = vi.hoisted(() => ({
  axiosClient: { get: vi.fn() },
  axiosClientWithAuth: { post: vi.fn() },
}));
vi.mock("@/utils/axios", () => clients);

describe("feature schemas", () => {
  it("accepts a movie with nullable metadata and enforces the rating range", () => {
    const movie = {
      title: "Arrival", rating: 8.5, thumbnail_url: null, provider: null,
      video_url: null, duration_seconds: null, category_id: null, movie_type_id: null, group_id: null,
    };
    expect(movies.movieSchema.safeParse(movie).success).toBe(true);
    expect(movies.movieSchema.safeParse({ ...movie, rating: 11 }).success).toBe(false);
  });

  it("requires a classification name after trimming", () => {
    const item = { name: "Drama", name_km: "", description: "", sort_order: 0, status: "ACTIVE" };
    expect(classificationSchema.safeParse(item).success).toBe(true);
    expect(classificationSchema.safeParse({ ...item, name: " " }).success).toBe(false);
  });

  it("trims comments and rejects blank content", () => {
    expect(comments.commentSchema.parse({ content: " Good film " }).content).toBe("Good film");
    expect(comments.commentSchema.safeParse({ content: " " }).success).toBe(false);
  });

  it("requires a positive provider priority", () => {
    const provider = { display_name: "Rumble", status: true, manual_upload_enabled: false, priority: 1 };
    expect(providers.providerSchema.safeParse(provider).success).toBe(true);
    expect(providers.providerSchema.safeParse({ ...provider, priority: 0 }).success).toBe(false);
  });
});

describe("feature reducers", () => {
  it("keeps movie filters when changing pages", () => {
    const filtered = movies.moviesReducer(undefined, movies.setFilters({ categoryId: "drama" }));
    const paged = movies.moviesReducer(filtered, movies.setPageNo(3));
    expect(paged.filters).toMatchObject({ categoryId: "drama", pageNo: 3 });
  });

  it("returns comments to the first page when the page size changes", () => {
    const filtered = comments.commentsReducer(undefined, comments.setSearchFilter("ending"));
    const paged = comments.commentsReducer(filtered, comments.setPageNo(3));
    expect(paged.filters.pageNo).toBe(3);
    const resized = comments.commentsReducer(paged, comments.setPageSize(30));
    expect(resized.filters).toMatchObject({ search: "ending", pageNo: 1, pageSize: 30 });
  });

  it("tracks provider loading and clears the test ID after a failed check", () => {
    const loaded = providers.providersReducer(undefined, providers.fetchProvidersService.fulfilled([], "load", undefined));
    expect(loaded.isLoading).toBe(false);
    const loading = providers.providersReducer(loaded, providers.fetchProvidersService.pending("reload", undefined));
    expect(loading.isLoading).toBe(true);
    const testing = providers.providersReducer(loaded, providers.testProviderService.pending("test", "rumble"));
    expect(testing.testingId).toBe("rumble");
    const failed = providers.providersReducer(testing, providers.testProviderService.rejected(new Error("offline"), "test", "rumble"));
    expect(failed).toMatchObject({ testingId: null, error: "offline" });
  });
});

describe("feature services", () => {
  it("loads a public movie by its encoded ID", async () => {
    const movie = { id: "film/1" };
    clients.axiosClient.get.mockResolvedValueOnce({ data: { data: movie } });
    await expect(movies.fetchPublicMovieById(movie.id)).resolves.toEqual(movie);
    expect(clients.axiosClient.get).toHaveBeenCalledWith("/api/v1/movies/film%2F1", { timeout: 5000 });
  });

  it("posts a comment with the authenticated client", async () => {
    const input = { movie_id: "film", content: "Great ending" };
    const comment = { id: "comment", ...input };
    clients.axiosClientWithAuth.post.mockResolvedValueOnce({ data: { data: comment } });
    await expect(comments.createComment(input)).resolves.toEqual(comment);
    expect(clients.axiosClientWithAuth.post).toHaveBeenLastCalledWith("/api/v1/comments", input);
  });

  it("tests an admin provider with the authenticated client", async () => {
    const result = { ok: true, code: "OK" };
    clients.axiosClientWithAuth.post.mockResolvedValueOnce({ data: { data: result } });
    await expect(providers.testAdminProvider("p/1")).resolves.toEqual(result);
    expect(clients.axiosClientWithAuth.post).toHaveBeenLastCalledWith("/api/v1/admin/providers/p%2F1/test");
  });
});
