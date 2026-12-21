import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post } }));

import { upload, uploadMulti } from "@/lib/media-client";

describe("upload", () => {
  beforeEach(() => vi.clearAllMocks());

  it("posts the file with its variants and returns the stored path", async () => {
    post.mockResolvedValue({ data: { data: { url: "/media/p/2026-01/id" } } });
    const progress = vi.fn();
    const path = await upload(new File(["x"], "a.png"), progress, "SMALL");
    expect(path).toBe("/media/p/2026-01/id");

    const [url, form, config] = post.mock.calls[0];
    expect(url).toBe("/api/v1/files/upload");
    expect((form as FormData).get("variants")).toBe("SMALL");
    expect((form as FormData).get("file")).toBeInstanceOf(File);

    config.onUploadProgress({ loaded: 50, total: 200 });
    config.onUploadProgress({ loaded: 5 });
    expect(progress).toHaveBeenCalledTimes(1);
    expect(progress).toHaveBeenCalledWith(25);
  });

  it("defaults to both variants", async () => {
    post.mockResolvedValue({ data: { data: { url: "/media/x" } } });
    await upload(new File(["x"], "a.png"), () => undefined);
    expect((post.mock.calls[0][1] as FormData).get("variants")).toBe("BOTH");
  });

  it("uploads to the multi endpoint and returns every size", async () => {
    const urls = { sm: "/media/p/m/i?size=sm", md: "/media/p/m/i?size=md", o: "/media/p/m/i" };
    post.mockResolvedValue({ data: { data: { urls } } });
    expect(await uploadMulti(new File(["x"], "a.png"))).toEqual(urls);
    expect(post.mock.calls[0][0]).toBe("/api/v1/files/upload/multi");
    expect((post.mock.calls[0][1] as FormData).has("variants")).toBe(false);
  });
});
