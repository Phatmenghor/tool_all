import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
const publicPost = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post }, axiosClient: { post: publicPost } }));

import reducer, { setUsageDays, setUsageIncludeTest } from "@/features/tool-usage/store/slice/tool-usage-slice";
import {
  createToolUsageService,
  deleteAllToolUsageService,
  deleteToolUsageService,
  exportToolUsage,
  fetchAllToolUsageService,
  fetchPopularTools,
  fetchToolUsageByIdService,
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
    await dispatch(fetchToolUsageByIdService("u1"));
    await dispatch(createToolUsageService({ toolSlug: "merge-pdf", test: true }));
    await dispatch(updateToolUsageService({ id: "u1", source: "SEARCH" }));
    await dispatch(deleteToolUsageService("u1"));
    await dispatch(deleteAllToolUsageService({ actor: "GUEST", confirm: true }));
    await dispatch(fetchToolUsageStatsService({ days: 7, includeTest: true }));
    await dispatch(fetchToolUsageStatsService());
    expect(post.mock.calls).toEqual([
      ["/api/v1/admin/tool-usage/all", { pageNo: 2, toolSlugs: ["merge-pdf"] }],
      ["/api/v1/admin/tool-usage/get", { id: "u1" }],
      ["/api/v1/admin/tool-usage/create", { toolSlug: "merge-pdf", test: true }],
      ["/api/v1/admin/tool-usage/update", { id: "u1", source: "SEARCH" }],
      ["/api/v1/admin/tool-usage/delete", { id: "u1" }],
      ["/api/v1/admin/tool-usage/delete-all", { actor: "GUEST", confirm: true }],
      ["/api/v1/admin/tool-usage/stats", { days: 7, includeTest: true }],
      ["/api/v1/admin/tool-usage/stats", {}],
    ]);
    expect(post.mock.calls.every(([url]) => !String(url).includes("?"))).toBe(true);
  });

  it("rejects with the server message when a call fails", async () => {
    post.mockRejectedValue({ response: { status: 400, data: { message: "confirm must be true" } } });
    const r = await dispatch(deleteAllToolUsageService({ confirm: true }));
    expect(r.type).toBe("toolUsage/deleteAll/rejected");
    expect(String(r.payload)).toContain("confirm");
  });

  it("exports the filtered rows as a blob and reads the file name from the response", async () => {
    const blob = new Blob(["id,toolSlug"], { type: "text/csv" });
    post.mockResolvedValue({ data: blob, headers: { "content-disposition": 'attachment; filename="tool-usage-2026-12-23.csv"' } });
    const out = await exportToolUsage({ search: "pdf", maxRows: 100 });
    expect(post).toHaveBeenCalledWith("/api/v1/admin/tool-usage/export", { search: "pdf", maxRows: 100 }, { responseType: "blob" });
    expect(out.fileName).toBe("tool-usage-2026-12-23.csv");
    expect(out.blob).toBe(blob);
    post.mockResolvedValue({ data: blob, headers: {} });
    expect((await exportToolUsage({})).fileName).toBe("tool-usage.csv");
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
});
