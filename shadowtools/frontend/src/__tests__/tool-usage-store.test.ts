import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
const publicPost = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post }, axiosClient: { post: publicPost } }));

import reducer, { setUsageDays, setUsageIncludeTest } from "@/features/tool-usage/store/slice/tool-usage-slice";
import {
  createToolUsageService,
  deleteToolUsageService,
  fetchAllToolUsageService,
  fetchPopularTools,
  fetchToolUsageStatsService,
  fetchTrendingTools,
  updateToolUsageService,
} from "@/features/tool-usage";

const dispatch = async (thunk: unknown) =>
  (thunk as (d: unknown, g: unknown, e: unknown) => Promise<{ payload: unknown; type: string }>)(vi.fn(), () => ({}), undefined);

beforeEach(() => {
  post.mockReset();
  publicPost.mockReset();
});

describe("tool usage services: every call is a POST with a JSON body, never path or query parameters", () => {
  it("sends each admin request to its endpoint with its body", async () => {
    post.mockResolvedValue({ data: { data: { ok: true } } });
    await dispatch(fetchAllToolUsageService({ pageNo: 2, toolSlugs: ["merge-pdf"] }));
    await dispatch(createToolUsageService({ toolSlug: "merge-pdf", test: true }));
    await dispatch(updateToolUsageService({ id: "u1", source: "SEARCH" }));
    await dispatch(deleteToolUsageService("u1"));
    await dispatch(fetchToolUsageStatsService({ days: 7, includeTest: true }));
    await dispatch(fetchToolUsageStatsService());
    expect(post.mock.calls).toEqual([
      ["/api/v1/admin/tool-usage/all", { pageNo: 2, toolSlugs: ["merge-pdf"] }],
      ["/api/v1/admin/tool-usage/create", { toolSlug: "merge-pdf", test: true }],
      ["/api/v1/admin/tool-usage/update", { id: "u1", source: "SEARCH" }],
      ["/api/v1/admin/tool-usage/delete", { id: "u1" }],
      ["/api/v1/admin/tool-usage/stats", { days: 7, includeTest: true }],
      ["/api/v1/admin/tool-usage/stats", {}],
    ]);
    expect(post.mock.calls.every(([url]) => !String(url).includes("?"))).toBe(true);
  });

  it("rejects with the server message when a call fails", async () => {
    post.mockRejectedValue({ response: { status: 400, data: { message: "Usage record not found" } } });
    const r = await dispatch(deleteToolUsageService("u1"));
    expect(r.type).toBe("toolUsage/delete/rejected");
    expect(String(r.payload)).toContain("not found");
  });

  it("popular and trending are public, send the window in the body and fall back to an empty list", async () => {
    publicPost.mockResolvedValueOnce({ data: { data: [{ rank: 1, slug: "merge-pdf" }] } });
    expect(await fetchPopularTools({ days: 7, limit: 4 })).toEqual([{ rank: 1, slug: "merge-pdf" }]);
    expect(publicPost).toHaveBeenCalledWith("/api/v1/public/tool-usage/popular", { days: 7, limit: 4 });
    publicPost.mockRejectedValueOnce(new Error("down"));
    expect(await fetchTrendingTools()).toEqual([]);
    expect(publicPost).toHaveBeenLastCalledWith("/api/v1/public/tool-usage/trending", {});
  });
});

describe("tool usage slice", () => {
  it("starts on real traffic only for 30 days and keeps the switches", () => {
    let s = reducer(undefined, { type: "init" });
    expect(s).toMatchObject({ days: 30, includeTest: false, stats: null });
    s = reducer(s, setUsageIncludeTest(true));
    s = reducer(s, setUsageDays(7));
    expect(s).toMatchObject({ days: 7, includeTest: true });
  });

  it("stores the stats, tracks loading and keeps the error", () => {
    let s = reducer(undefined, fetchToolUsageStatsService.pending("r", undefined));
    expect(s.isStatsLoading).toBe(true);
    const stats = { days: 30, includeTest: false, totalViews: 5 } as never;
    s = reducer(s, fetchToolUsageStatsService.fulfilled(stats, "r", undefined));
    expect(s).toMatchObject({ isStatsLoading: false, stats });
    s = reducer(s, fetchToolUsageStatsService.rejected(null, "r", undefined, "boom"));
    expect(s.statsError).toBe("boom");
  });

  it("drops the answer of an older request, so a quick window change is not overwritten", () => {
    let s = reducer(undefined, fetchToolUsageStatsService.pending("old", undefined));
    s = reducer(s, fetchToolUsageStatsService.pending("new", undefined));
    s = reducer(s, fetchToolUsageStatsService.fulfilled({ days: 7 } as never, "new", undefined));
    s = reducer(s, fetchToolUsageStatsService.fulfilled({ days: 30 } as never, "old", undefined));
    expect(s.stats).toMatchObject({ days: 7 });
  });
});
