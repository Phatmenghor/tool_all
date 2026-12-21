import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: client }));

import { apiDelete, apiGet, apiPost, apiPut } from "@/utils/axios/api";

const ok = (data: unknown) => ({ data: { success: true, message: "", data, timestamp: "" } });

describe("api helpers", () => {
  beforeEach(() => vi.clearAllMocks());

  it("unwraps the response envelope for every verb", async () => {
    client.get.mockResolvedValue(ok({ a: 1 }));
    client.post.mockResolvedValue(ok("p"));
    client.put.mockResolvedValue(ok("u"));
    client.delete.mockResolvedValue(ok(null));
    expect(await apiGet("/x")).toEqual({ a: 1 });
    expect(await apiPost("/x", { b: 2 })).toBe("p");
    expect(await apiPut("/x", { b: 2 })).toBe("u");
    expect(await apiDelete("/x")).toBeNull();
    expect(client.post).toHaveBeenCalledWith("/x", { b: 2 }, { signal: undefined });
  });

  it("propagates failures", async () => {
    client.get.mockRejectedValue(new Error("down"));
    await expect(apiGet("/x")).rejects.toThrow("down");
  });
});
